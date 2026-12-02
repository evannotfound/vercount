export function GET() {
  return Response.json(
    { service: "web", status: "ready" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
