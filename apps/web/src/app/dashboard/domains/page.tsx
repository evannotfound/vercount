"use client";

import { useState, useEffect } from "react";
import { useSession } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { HomeIcon, Globe, ArrowRight } from "lucide-react";
import DashboardHeader from "@/components/dashboard/dashboard-header";
import {
  apiClient,
  requireApiClientData,
  throwApiClientError,
} from "@/lib/api/client";
import { safeDecodeURIComponent } from "@/utils/url";
import { VerificationType } from "@/types/domain";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// Types
interface Domain {
  id: string;
  name: string;
  verified: boolean;
  verificationCode: string;
  verificationType: VerificationType;
  createdAt: string;
  updatedAt: string;
  counters?: {
    sitePv: number;
    siteUv: number;
    pageViews: PageViewData[];
  };
}

interface PageViewData {
  path: string;
  views: number;
}

export default function DomainsPage() {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const [domains, setDomains] = useState<Domain[]>([]);
  const [newDomain, setNewDomain] = useState("");
  const [domainsLoading, setDomainsLoading] = useState(true);
  const [addingDomain, setAddingDomain] = useState(false);
  const [showUnlinkDialog, setShowUnlinkDialog] = useState(false);
  const [domainToUnlink, setDomainToUnlink] = useState<string | null>(null);
  const [domainVerificationTabs, setDomainVerificationTabs] = useState<Record<string, VerificationType>>({});

  // Redirect if not authenticated
  useEffect(() => {
    fetchDomains();
  }, []);

  // Fetch domains from API
  const fetchDomains = async () => {
    try {
      setDomainsLoading(true);
      const result = await apiClient("/domains");
      throwApiClientError(result.error);
      const data = requireApiClientData(result.data);
      setDomains(data.domains);
    } catch (error) {
      console.error("Error fetching domains:", error);
      toast.error("Failed to load domains");
    } finally {
      setDomainsLoading(false);
    }
  };

  // Add a new domain
  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!newDomain) {
      toast.error("Please enter a domain name");
      return;
    }
    
    try {
      setAddingDomain(true);
      const result = await apiClient("@post/domains", {
        body: {
          domain: newDomain,
        },
      });
      throwApiClientError(result.error);
      const data = requireApiClientData(result.data);
      toast.success(data.message);
      setNewDomain("");
      fetchDomains();
    } catch (error) {
      console.error("Error adding domain:", error);
      toast.error(error instanceof Error ? error.message : "Failed to add domain");
    } finally {
      setAddingDomain(false);
    }
  };

  const handleVerifyDomain = async (e: React.MouseEvent, domainId: string) => {
    e.stopPropagation();
    const domain = domains.find((d) => d.id === domainId);
    if (!domain) {
      return;
    }

    // Get the selected verification method for this domain
    const selectedMethod = domainVerificationTabs[domainId] || domain.verificationType;
    
    const verifyPromise = async () => {
      if (selectedMethod !== domain.verificationType) {
        const methodResult = await apiClient(
          "@post/domains/verification-method",
          {
            body: {
              domainId: domain.id,
              verificationType: selectedMethod,
            },
          },
        );
        throwApiClientError(methodResult.error);
        requireApiClientData(methodResult.data);
      }

      const result = await apiClient("@post/domains/verify", {
        body: {
          domainId: domain.id,
        },
      });
      throwApiClientError(result.error);
      return requireApiClientData(result.data);
    };
    
    const loadingMessage = selectedMethod === VerificationType.DNS ? "Checking DNS records..." : "Checking verification file...";
    
    toast.promise(verifyPromise, {
      loading: loadingMessage,
      success: (data) => {
        fetchDomains(); // Refresh the domains list
        return data.message || "Domain verified successfully!";
      },
      error: (err) => {
        console.error("Verification error:", err);
        return err.message || "Failed to verify domain";
      },
    });
  };

  // Unlink a domain
  const handleUnlinkDomain = async (e: React.MouseEvent, domainId: string) => {
    e.stopPropagation();
    
    // Open the dialog and set the domain to unlink
    setDomainToUnlink(domainId);
    setShowUnlinkDialog(true);
  };
  
  // Perform the actual unlinking after confirmation
  const confirmUnlinkDomain = async () => {
    if (!domainToUnlink) return;
    
    try {
      const result = await apiClient("@post/domains/unlink", {
        query: {
          id: domainToUnlink,
        },
      });
      throwApiClientError(result.error);
      const data = requireApiClientData(result.data);
      toast.success(data.message);
      fetchDomains(); // Refresh the domains list
    } catch (error) {
      console.error("Error unlinking domain:", error);
      toast.error(error instanceof Error ? error.message : "Failed to unlink domain");
    } finally {
      setShowUnlinkDialog(false);
      setDomainToUnlink(null);
    }
  };

  const handleVerificationMethodChange = (domainId: string, newMethod: VerificationType) => {
    setDomainVerificationTabs(prev => ({
      ...prev,
      [domainId]: newMethod
    }));
  };

  return (
    <div className="flex-1 flex flex-col">
      {/* Breadcrumb header */}
      <DashboardHeader items={[
        { label: "Home", href: "/", icon: HomeIcon },
        { label: "Dashboard", href: "/dashboard" },
        { label: "Domains" },
      ]} />

      {/* Main content */}
      <div className="flex-1 p-4 md:p-8">
        <div className="max-w-5xl w-full mx-auto">
          <div className="flex items-center justify-between mb-8">
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Domains</h1>
            <Button variant="outline" onClick={() => router.push('/dashboard')}>
              Back to Dashboard
            </Button>
          </div>
          
          <div className="space-y-8">
            {/* Add domain form */}
            <div className="flex gap-3 items-end">
              <div className="flex-1">
                <Label htmlFor="domain-name" className="text-sm font-medium mb-2">Add a domain</Label>
                <Input
                  id="domain-name"
                  placeholder="example.com"
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  disabled={addingDomain}
                  className="h-10"
                />
              </div>
              <Button 
                type="submit" 
                disabled={addingDomain} 
                onClick={handleAddDomain}
                className="h-10"
              >
                {addingDomain ? "Adding..." : "Add"}
              </Button>
            </div>
            
            {/* Domains list */}
            <div>
              <h2 className="text-lg font-medium mb-4">My domains</h2>
              
              {domainsLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="p-4 border rounded-lg bg-secondary/5">
                      <div className="flex flex-col md:flex-row justify-between md:items-center gap-2">
                        <div className="flex flex-col gap-2">
                          <Skeleton className="h-5 w-40" />
                          <Skeleton className="h-4 w-24" />
                        </div>
                        <div className="flex flex-col gap-2">
                          <Skeleton className="h-4 w-32" />
                          <Skeleton className="h-4 w-32" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : domains.length === 0 ? (
                <div className="border border-dashed rounded-lg p-8 text-center bg-secondary/2">
                  <Globe className="w-10 h-10 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">No domains added yet.</p>
                  <p className="text-sm text-muted-foreground mt-1">Add your first domain to start tracking analytics.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {domains.map((domain) => (
                    <div
                      key={domain.id}
                      className="border rounded-lg overflow-hidden bg-secondary/5 hover:bg-secondary/10 transition-colors"
                    >
                      <div className="p-4 flex justify-between items-center">
                        <div className="flex items-center gap-3">
                          <div className={`w-2 h-2 rounded-full ${domain.verified ? 'bg-green-500' : 'bg-amber-500'}`} />
                          <h3 className="font-medium">{domain.name}</h3>
                          {!domain.verified && (
                            <span className="text-xs text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
                              Pending verification
                            </span>
                          )}
                        </div>
                        
                        <div className="flex gap-2">
                          {!domain.verified && (
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={(e) => handleVerifyDomain(e, domain.id)}
                            >
                              Verify
                            </Button>
                          )}
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              // Edit functionality would go here
                            }}
                          >
                            Edit
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm"
                            className="text-red-500 hover:text-red-600 hover:bg-red-50"
                            onClick={(e) => handleUnlinkDomain(e, domain.id)}
                          >
                            Unlink
                          </Button>
                        </div>
                      </div>
                      
                      {/* Verification instructions or analytics summary */}
                      {!domain.verified ? (
                        <div className="border-t p-4 bg-black">
                          <h4 className="text-sm font-medium mb-3">Verification required</h4>
                          
                          <Tabs 
                            value={domainVerificationTabs[domain.id] || domain.verificationType} 
                            onValueChange={(value) => handleVerificationMethodChange(domain.id, value as VerificationType)}
                            className="w-full"
                          >
                            <TabsList className="grid w-full grid-cols-2">
                              <TabsTrigger value={VerificationType.DNS}>DNS Record</TabsTrigger>
                              <TabsTrigger value={VerificationType.FILE}>File Upload</TabsTrigger>
                            </TabsList>
                            
                            <TabsContent value={VerificationType.DNS} className="space-y-4">
                              <p className="text-xs text-muted-foreground">
                                Add this TXT record to your DNS configuration to verify ownership:
                              </p>
                              
                              <div className="bg-secondary/20 rounded-md p-3 overflow-x-auto">
                                <table className="w-full text-xs">
                                  <thead className="text-left">
                                    <tr>
                                      <th className="pb-2 text-muted-foreground">Type</th>
                                      <th className="pb-2 text-muted-foreground">Name</th>
                                      <th className="pb-2 text-muted-foreground">Value</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    <tr>
                                      <td className="py-1 font-mono">TXT</td>
                                      <td className="py-1 font-mono">_vercount.{domain.name}</td>
                                      <td className="py-1 font-mono">vercount-domain-verify={domain.name},{domain.verificationCode}</td>
                                    </tr>
                                  </tbody>
                                </table>
                              </div>
                            </TabsContent>
                            
                            <TabsContent value={VerificationType.FILE} className="space-y-4">
                              <p className="text-xs text-muted-foreground">
                                Upload a verification file to your website to verify ownership:
                              </p>
                              
                              <div className="bg-secondary/20 rounded-md p-3 overflow-x-auto">
                                <div className="space-y-2">
                                  <div>
                                    <span className="text-xs text-muted-foreground">File Location:</span>
                                    <div className="font-mono text-xs mt-1">
                                      https://{domain.name}/.well-known/vercount-verify-{domain.verificationCode}.txt
                                    </div>
                                  </div>
                                  <div>
                                    <span className="text-xs text-muted-foreground">File Content:</span>
                                    <div className="font-mono text-xs mt-1 p-2 bg-secondary/30 rounded">
                                      vercount-domain-verify={domain.name},{domain.verificationCode}
                                    </div>
                                  </div>
                                </div>
                              </div>
                              
                              <p className="text-xs text-muted-foreground">
                                Create a folder named <code className="bg-secondary/30 px-1 rounded">.well-known</code> in your website root, 
                                then upload the verification file with the exact name and content shown above.
                              </p>
                            </TabsContent>
                          </Tabs>
                          
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="w-full mt-4"
                            onClick={(e) => handleVerifyDomain(e, domain.id)}
                          >
                            Check verification
                          </Button>
                        </div>
                      ) : (
                        <div 
                          className="border-t p-4 cursor-pointer hover:bg-primary/3 transition-colors bg-black" 
                          onClick={() => router.push(`/dashboard/analytics?domain=${domain.name}`)}
                        >
                          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div className="flex gap-6">
                              <div>
                                <p className="text-2xl font-semibold">{domain.counters?.sitePv || 0}</p>
                                <p className="text-xs text-muted-foreground">Page Views</p>
                              </div>
                              <div>
                                <p className="text-2xl font-semibold">{domain.counters?.siteUv || 0}</p>
                                <p className="text-xs text-muted-foreground">Unique Visitors</p>
                              </div>
                            </div>
                            
                            <Button 
                              variant="ghost" 
                              size="sm"
                              className="gap-1 text-primary/80 hover:text-primary hover:bg-primary/5 w-full sm:w-auto"
                              onClick={(e) => {
                                e.stopPropagation();
                                router.push(`/dashboard/analytics?domain=${domain.name}`);
                              }}
                            >
                              View Analytics <ArrowRight className="w-3 h-3 ml-1" />
                            </Button>
                          </div>
                          
                          {domain.counters?.pageViews && domain.counters.pageViews.length > 0 && (
                            <div className="mt-4 pt-4 border-t">
                              <p className="text-xs text-muted-foreground mb-2">Top Pages</p>
                              <div className="space-y-2">
                                {domain.counters.pageViews.slice(0, 3).map((page, i) => (
                                  <div key={i} className="flex justify-between items-center text-sm">
                                    <span className="truncate max-w-[70%] text-xs">{safeDecodeURIComponent(page.path)}</span>
                                    <span className="text-xs font-medium">{page.views}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Domain unlink confirmation dialog */}
      <AlertDialog open={showUnlinkDialog} onOpenChange={setShowUnlinkDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unlink Domain</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to unlink this domain? This will remove it from your dashboard but preserve the analytics data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmUnlinkDomain}>Unlink</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
} 
