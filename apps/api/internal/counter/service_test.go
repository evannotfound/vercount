package counter

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"testing"

	miniredis "github.com/alicebob/miniredis/v2"
	redis "github.com/redis/go-redis/v9"
)

type noopLogger struct{}

func (noopLogger) Debug(string, any) {}
func (noopLogger) Info(string, any)  {}
func (noopLogger) Warn(string, any)  {}
func (noopLogger) Error(string, any) {}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (fn roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return fn(req)
}

func TestFetchSiteUVIgnoresLegacyRedisValuesWhenBusuanziDataExists(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })

	if err := client.SAdd(ctx, "uv:site:example.com", "203.0.113.10").Err(); err != nil {
		t.Fatalf("seed legacy site set: %v", err)
	}
	if err := client.Set(ctx, "uv:baseline:example.com", 41, 0).Err(); err != nil {
		t.Fatalf("seed legacy baseline: %v", err)
	}

	service := newTestService(client, func(req *http.Request) (*http.Response, error) {
		if req.URL.String() != busuanziURL {
			t.Fatalf("unexpected Busuanzi URL %q", req.URL.String())
		}

		return jsonpResponse(`{"site_uv":7,"site_pv":0,"page_pv":0}`), nil
	})

	got, err := service.FetchSiteUV(ctx, NormalizeTarget("example.com", "/"))
	if err != nil {
		t.Fatalf("fetch site UV: %v", err)
	}
	if got != 7 {
		t.Fatalf("expected Busuanzi-backed UV 7, got %d", got)
	}

	stored, err := client.Get(ctx, "uv:site:count:example.com").Result()
	if err != nil {
		t.Fatalf("read numeric UV key: %v", err)
	}
	if stored != "7" {
		t.Fatalf("expected numeric UV key to persist 7, got %q", stored)
	}
}

func TestFetchSiteUVFallsBackToZeroWithoutBusuanziAndIgnoresLegacyRedisValues(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })

	if err := client.SAdd(ctx, "uv:site:example.com", "203.0.113.10").Err(); err != nil {
		t.Fatalf("seed legacy site set: %v", err)
	}
	if err := client.Set(ctx, "uv:baseline:example.com", 41, 0).Err(); err != nil {
		t.Fatalf("seed legacy baseline: %v", err)
	}

	service := newTestService(client, func(*http.Request) (*http.Response, error) {
		return nil, fmt.Errorf("busuanzi unavailable")
	})

	got, err := service.FetchSiteUV(ctx, NormalizeTarget("example.com", "/"))
	if err != nil {
		t.Fatalf("fetch site UV: %v", err)
	}
	if got != 0 {
		t.Fatalf("expected zero UV when Busuanzi is unavailable, got %d", got)
	}

	stored, err := client.Get(ctx, "uv:site:count:example.com").Result()
	if err != nil {
		t.Fatalf("read numeric UV key: %v", err)
	}
	if stored != "0" {
		t.Fatalf("expected numeric UV key to persist 0, got %q", stored)
	}
}

func TestNormalizeTargetCanonicalizesHostAndPath(t *testing.T) {
	normalized := NormalizeTarget(" Example.COM ", "/blog/index/")

	if normalized.Host != "example.com" {
		t.Fatalf("expected lowercased host, got %q", normalized.Host)
	}
	if normalized.Path != "/blog" {
		t.Fatalf("expected canonical path /blog, got %q", normalized.Path)
	}
}

func TestNormalizeTargetTruncatesLongPaths(t *testing.T) {
	normalized := NormalizeTarget("example.com", "/"+strings.Repeat("a", 250))

	if len(normalized.Path) != maxTrackedPathLength {
		t.Fatalf("expected path length %d, got %d", maxTrackedPathLength, len(normalized.Path))
	}
}

func TestFetchPagePVInitializesNormalizedPageAndInventory(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })

	service := newTestService(client, func(req *http.Request) (*http.Response, error) {
		if req.URL.String() != busuanziURL {
			t.Fatalf("unexpected Busuanzi URL %q", req.URL.String())
		}
		if got := req.Header.Get("Referer"); got != "https://example.com/blog" {
			t.Fatalf("expected normalized referer, got %q", got)
		}

		return jsonpResponse(`{"site_uv":0,"site_pv":0,"page_pv":9}`), nil
	})

	target := NormalizeTarget(" Example.com ", "/blog/index/")
	got, err := service.FetchPagePV(ctx, target)
	if err != nil {
		t.Fatalf("fetch page PV: %v", err)
	}
	if got != 9 {
		t.Fatalf("expected Busuanzi-backed page PV 9, got %d", got)
	}

	stored, err := client.Get(ctx, "pv:page:example.com:/blog").Result()
	if err != nil {
		t.Fatalf("read normalized page key: %v", err)
	}
	if stored != "9" {
		t.Fatalf("expected normalized page key to persist 9, got %q", stored)
	}

	paths, err := client.SMembers(ctx, "pv:page:index:example.com").Result()
	if err != nil {
		t.Fatalf("read page inventory: %v", err)
	}
	if len(paths) != 1 || paths[0] != "/blog" {
		t.Fatalf("expected normalized page inventory, got %#v", paths)
	}
}

func TestIncrementPagePVAdmitsPageBelowLimit(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })

	service := newTestService(client, func(*http.Request) (*http.Response, error) {
		return jsonpResponse(`{"site_uv":0,"site_pv":0,"page_pv":9}`), nil
	})
	target := NormalizeTarget("example.com", "/new")

	got, err := service.IncrementPagePV(ctx, target)
	if err != nil {
		t.Fatalf("increment page PV: %v", err)
	}
	if got != 10 {
		t.Fatalf("expected initialized page PV 10, got %d", got)
	}

	assertPageState(t, client, target, "10", true)
}

func TestIncrementPagePVKeepsExistingPageAtLimit(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })
	target := NormalizeTarget("example.com", "/existing")

	seedInventory(t, client, target.Host, MaxTrackedPagesPerHost-1)
	if err := client.SAdd(ctx, pageInventoryKey(target.Host), target.Path).Err(); err != nil {
		t.Fatalf("seed existing inventory path: %v", err)
	}
	if err := client.Set(ctx, pagePVKey(target), 9, 0).Err(); err != nil {
		t.Fatalf("seed existing page PV: %v", err)
	}

	service := newTestService(client, func(*http.Request) (*http.Response, error) {
		return nil, fmt.Errorf("fallback should not run for an existing page")
	})
	got, err := service.IncrementPagePV(ctx, target)
	if err != nil {
		t.Fatalf("increment existing page PV: %v", err)
	}
	if got != 10 {
		t.Fatalf("expected existing page PV 10, got %d", got)
	}

	cardinality, err := client.SCard(ctx, pageInventoryKey(target.Host)).Result()
	if err != nil {
		t.Fatalf("read inventory cardinality: %v", err)
	}
	if cardinality != MaxTrackedPagesPerHost {
		t.Fatalf("expected inventory cardinality %d, got %d", MaxTrackedPagesPerHost, cardinality)
	}
	assertPageState(t, client, target, "10", true)
}

func TestPagePVDeniesNewPageAtLimitWithoutFallback(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })
	target := NormalizeTarget("example.com", "/denied")
	seedInventory(t, client, target.Host, MaxTrackedPagesPerHost)

	service := newTestService(client, func(*http.Request) (*http.Response, error) {
		t.Fatal("fallback should not run for a denied page")
		return nil, nil
	})

	fetched, err := service.FetchPagePV(ctx, target)
	if err != nil {
		t.Fatalf("fetch denied page PV: %v", err)
	}
	if fetched != 0 {
		t.Fatalf("expected denied fetch to return 0, got %d", fetched)
	}

	incremented, err := service.IncrementPagePV(ctx, target)
	if err != nil {
		t.Fatalf("increment denied page PV: %v", err)
	}
	if incremented != 0 {
		t.Fatalf("expected denied increment to return 0, got %d", incremented)
	}

	assertPageState(t, client, target, "", false)
	cardinality, err := client.SCard(ctx, pageInventoryKey(target.Host)).Result()
	if err != nil {
		t.Fatalf("read inventory cardinality: %v", err)
	}
	if cardinality != MaxTrackedPagesPerHost {
		t.Fatalf("expected inventory to stay at %d, got %d", MaxTrackedPagesPerHost, cardinality)
	}
}

func TestPageMaintenanceLockPausesPageWrites(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })
	target := NormalizeTarget("example.com", "/existing")

	if err := client.SAdd(ctx, pageInventoryKey(target.Host), target.Path).Err(); err != nil {
		t.Fatalf("seed page inventory: %v", err)
	}
	if err := client.Set(ctx, pagePVKey(target), 9, 0).Err(); err != nil {
		t.Fatalf("seed page PV: %v", err)
	}
	if err := client.Set(ctx, pageMaintenanceKey(target.Host), "token", 0).Err(); err != nil {
		t.Fatalf("seed page maintenance lock: %v", err)
	}

	service := newTestService(client, func(*http.Request) (*http.Response, error) {
		return nil, fmt.Errorf("fallback should not run for an existing page")
	})
	paused, err := service.IncrementPagePV(ctx, target)
	if err != nil {
		t.Fatalf("increment page under maintenance: %v", err)
	}
	if paused != 0 {
		t.Fatalf("expected maintenance write to return 0, got %d", paused)
	}
	assertPageState(t, client, target, "9", true)

	if err := client.Del(ctx, pageMaintenanceKey(target.Host)).Err(); err != nil {
		t.Fatalf("release page maintenance lock: %v", err)
	}
	resumed, err := service.IncrementPagePV(ctx, target)
	if err != nil {
		t.Fatalf("increment page after maintenance: %v", err)
	}
	if resumed != 10 {
		t.Fatalf("expected resumed page PV 10, got %d", resumed)
	}
}

func TestPageMaintenanceLockAfterAdmissionPreventsInitialization(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })
	target := NormalizeTarget("example.com", "/new")

	service := newTestService(client, func(*http.Request) (*http.Response, error) {
		if err := client.Set(ctx, pageMaintenanceKey(target.Host), "token", 0).Err(); err != nil {
			t.Fatalf("acquire page maintenance lock: %v", err)
		}
		return jsonpResponse(`{"site_uv":0,"site_pv":0,"page_pv":9}`), nil
	})

	got, err := service.FetchPagePV(ctx, target)
	if err != nil {
		t.Fatalf("fetch page PV: %v", err)
	}
	if got != 0 {
		t.Fatalf("expected locked initialization to return 0, got %d", got)
	}
	assertPageState(t, client, target, "", true)
}

func TestPageMaintenanceLockAfterAdmissionPreventsIncrement(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })
	target := NormalizeTarget("example.com", "/existing")

	if err := client.SAdd(ctx, pageInventoryKey(target.Host), target.Path).Err(); err != nil {
		t.Fatalf("seed page inventory: %v", err)
	}
	if err := client.Set(ctx, pagePVKey(target), 9, 0).Err(); err != nil {
		t.Fatalf("seed page PV: %v", err)
	}

	service := newTestService(client, func(*http.Request) (*http.Response, error) {
		return nil, fmt.Errorf("fallback should not run for an existing page")
	})
	admitted, err := service.admitPage(ctx, target)
	if err != nil {
		t.Fatalf("admit existing page: %v", err)
	}
	if !admitted {
		t.Fatal("expected existing page admission")
	}
	if err := client.Set(ctx, pageMaintenanceKey(target.Host), "token", 0).Err(); err != nil {
		t.Fatalf("acquire page maintenance lock: %v", err)
	}

	result, err := incrementPageScript.Run(
		ctx,
		client,
		[]string{
			pagePVKey(target),
			pageInventoryKey(target.Host),
			pageInventoryReadyKey(target.Host),
			pageMaintenanceKey(target.Host),
		},
		ExpirationTime,
		target.Path,
		MaxTrackedPagesPerHost,
	).Int64()
	if err != nil {
		t.Fatalf("run fenced page increment: %v", err)
	}
	if result != -1 {
		t.Fatalf("expected locked increment result -1, got %d", result)
	}
	assertPageState(t, client, target, "9", true)
}

func TestPublicPageAdmissionHasHourlyNewPathLimit(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })
	service := newTestService(client, func(*http.Request) (*http.Response, error) {
		return jsonpResponse(`{"site_uv":0,"site_pv":0,"page_pv":0}`), nil
	})

	for index := 0; index < MaxNewPagesPerHostPerHour; index++ {
		target := NormalizeTarget("example.com", fmt.Sprintf("/new-%d", index))
		if _, err := service.FetchPagePV(ctx, target); err != nil {
			t.Fatalf("admit page %d: %v", index, err)
		}
	}

	denied := NormalizeTarget("example.com", "/denied")
	if got, err := service.FetchPagePV(ctx, denied); err != nil {
		t.Fatalf("fetch denied page: %v", err)
	} else if got != 0 {
		t.Fatalf("expected denied page to return 0, got %d", got)
	}
	assertPageState(t, client, denied, "", false)

	existing := NormalizeTarget("example.com", "/new-0")
	if got, err := service.IncrementPagePV(ctx, existing); err != nil {
		t.Fatalf("increment existing page: %v", err)
	} else if got != 1 {
		t.Fatalf("expected existing page to increment to 1, got %d", got)
	}
}

func TestExistingUnindexedPageBypassesNewPathLimit(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })
	target := NormalizeTarget("example.com", "/existing")

	if err := client.Set(ctx, pageAdmissionRateKey(target.Host), MaxNewPagesPerHostPerHour, 0).Err(); err != nil {
		t.Fatalf("seed page admission rate: %v", err)
	}
	if err := client.Set(ctx, pagePVKey(target), 9, 0).Err(); err != nil {
		t.Fatalf("seed existing page PV: %v", err)
	}

	service := newTestService(client, func(*http.Request) (*http.Response, error) {
		return nil, fmt.Errorf("fallback should not run for an existing page")
	})
	got, err := service.IncrementPagePV(ctx, target)
	if err != nil {
		t.Fatalf("increment existing page: %v", err)
	}
	if got != 10 {
		t.Fatalf("expected existing page PV 10, got %d", got)
	}
	assertPageState(t, client, target, "10", true)
}

func TestExistingPagesContinueWithOversizedLegacyInventory(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })
	seedInventory(t, client, "example.com", MaxTrackedPagesPerHost+1)

	indexed := NormalizeTarget("example.com", "/seed-0")
	unindexed := NormalizeTarget("example.com", "/unindexed")
	for _, target := range []Target{indexed, unindexed} {
		if err := client.Set(ctx, pagePVKey(target), 9, 0).Err(); err != nil {
			t.Fatalf("seed existing page PV: %v", err)
		}
	}

	service := newTestService(client, func(*http.Request) (*http.Response, error) {
		return nil, fmt.Errorf("fallback should not run for an existing page")
	})
	for _, target := range []Target{indexed, unindexed} {
		got, err := service.IncrementPagePV(ctx, target)
		if err != nil {
			t.Fatalf("increment existing page %s: %v", target.Path, err)
		}
		if got != 10 {
			t.Fatalf("expected existing page %s PV 10, got %d", target.Path, got)
		}
	}

	cardinality, err := client.SCard(ctx, pageInventoryKey("example.com")).Result()
	if err != nil {
		t.Fatalf("read oversized inventory: %v", err)
	}
	if cardinality != MaxTrackedPagesPerHost+1 {
		t.Fatalf("expected oversized inventory to remain unchanged, got %d", cardinality)
	}
}

func TestConcurrentPageAdmissionDoesNotExceedLimit(t *testing.T) {
	ctx := context.Background()
	server := mustStartMiniRedisCounter(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })
	seedInventory(t, client, "example.com", MaxTrackedPagesPerHost-10)

	service := newTestService(client, func(*http.Request) (*http.Response, error) {
		return jsonpResponse(`{"site_uv":0,"site_pv":0,"page_pv":0}`), nil
	})

	var wg sync.WaitGroup
	errors := make(chan error, 20)
	for index := 0; index < 20; index++ {
		wg.Add(1)
		go func(index int) {
			defer wg.Done()
			target := NormalizeTarget("example.com", fmt.Sprintf("/concurrent-%d", index))
			if _, err := service.IncrementPagePV(ctx, target); err != nil {
				errors <- err
			}
		}(index)
	}
	wg.Wait()
	close(errors)

	for err := range errors {
		t.Fatalf("concurrent page increment: %v", err)
	}

	cardinality, err := client.SCard(ctx, pageInventoryKey("example.com")).Result()
	if err != nil {
		t.Fatalf("read inventory cardinality: %v", err)
	}
	if cardinality != MaxTrackedPagesPerHost {
		t.Fatalf("expected bounded inventory cardinality %d, got %d", MaxTrackedPagesPerHost, cardinality)
	}

	created := 0
	for index := 0; index < 20; index++ {
		target := NormalizeTarget("example.com", fmt.Sprintf("/concurrent-%d", index))
		exists, err := client.Exists(ctx, pagePVKey(target)).Result()
		if err != nil {
			t.Fatalf("check concurrent page key: %v", err)
		}
		created += int(exists)
	}
	if created != 10 {
		t.Fatalf("expected exactly 10 admitted page keys, got %d", created)
	}
}

func newTestService(client *redis.Client, roundTrip roundTripFunc) *Service {
	service := NewService(client, noopLogger{})
	service.httpClient = &http.Client{Transport: roundTrip}
	return service
}

func jsonpResponse(body string) *http.Response {
	return &http.Response{
		StatusCode: http.StatusOK,
		Header:     make(http.Header),
		Body: io.NopCloser(strings.NewReader(
			"BusuanziCallback_777487655111(" + body + ");",
		)),
	}
}

func seedInventory(t *testing.T, client *redis.Client, host string, count int) {
	t.Helper()

	members := make([]any, count)
	for index := 0; index < count; index++ {
		members[index] = fmt.Sprintf("/seed-%d", index)
	}
	if err := client.SAdd(context.Background(), pageInventoryKey(host), members...).Err(); err != nil {
		t.Fatalf("seed page inventory: %v", err)
	}
}

func assertPageState(t *testing.T, client *redis.Client, target Target, expectedValue string, expectedMember bool) {
	t.Helper()
	ctx := context.Background()

	value, err := client.Get(ctx, pagePVKey(target)).Result()
	if expectedValue == "" && err == redis.Nil {
		value = ""
	} else if err != nil {
		t.Fatalf("read page PV: %v", err)
	}
	if value != expectedValue {
		t.Fatalf("expected page PV %q, got %q", expectedValue, value)
	}

	member, err := client.SIsMember(ctx, pageInventoryKey(target.Host), target.Path).Result()
	if err != nil {
		t.Fatalf("check inventory member: %v", err)
	}
	if member != expectedMember {
		t.Fatalf("expected inventory membership %t, got %t", expectedMember, member)
	}
}

func mustStartMiniRedisCounter(t *testing.T) *miniredis.Miniredis {
	t.Helper()

	server, err := miniredis.Run()
	if err != nil {
		t.Fatalf("start miniredis: %v", err)
	}

	t.Cleanup(server.Close)
	return server
}
