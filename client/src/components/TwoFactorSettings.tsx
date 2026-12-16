import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Shield, Loader2 } from "lucide-react";

export function TwoFactorSettings() {
  const { toast } = useToast();
  const utils = trpc.useUtils();
  
  const [setupCode, setSetupCode] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [showSetup, setShowSetup] = useState(false);
  
  const { data: status, isLoading } = trpc.twoFactor.getStatus.useQuery();
  const generateSecret = trpc.twoFactor.generateSecret.useMutation();
  const enable2FA = trpc.twoFactor.enable.useMutation({
    onSuccess: () => {
      toast({ title: "2FA activé avec succès" });
      setShowSetup(false);
      setSetupCode("");
      utils.twoFactor.getStatus.invalidate();
    },
    onError: (error: any) => {
      toast({ 
        title: "Erreur",
        description: error.message,
        variant: "destructive"
      });
    },
  });
  
  const disable2FA = trpc.twoFactor.disable.useMutation({
    onSuccess: () => {
      toast({ title: "2FA désactivé" });
      setDisableCode("");
      utils.twoFactor.getStatus.invalidate();
    },
    onError: (error: any) => {
      toast({
        title: "Erreur",
        description: error.message,
        variant: "destructive"
      });
    },
  });

  const handleStartSetup = async () => {
    setShowSetup(true);
    await generateSecret.mutateAsync();
  };

  const handleEnable = () => {
    if (!setupCode || !generateSecret.data?.secret) return;
    enable2FA.mutate({
      secret: generateSecret.data.secret,
      code: setupCode,
    });
  };

  const handleDisable = () => {
    if (!disableCode) return;
    disable2FA.mutate({ code: disableCode });
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5" />
          <CardTitle className="text-sm">Authentification à deux facteurs (2FA)</CardTitle>
        </div>
        <CardDescription className="text-[13px]">
          Renforcez la sécurité de votre compte avec Google Authenticator
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!status?.enabled ? (
          <>
            {!showSetup ? (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  L'authentification à deux facteurs ajoute une couche de sécurité supplémentaire à votre compte.
                </p>
                <Button onClick={handleStartSetup} disabled={generateSecret.isPending}>
                  {generateSecret.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Activer le 2FA
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>1. Scannez ce QR code avec Google Authenticator</Label>
                  {generateSecret.data?.qrCode ? (
                    <div className="flex justify-center p-4 bg-white rounded-lg border">
                      <img 
                        src={generateSecret.data.qrCode} 
                        alt="QR Code" 
                        className="w-48 h-48"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-48 border rounded-lg">
                      <Loader2 className="h-8 w-8 animate-spin" />
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label>Ou entrez cette clé manuellement :</Label>
                  <div className="p-3 bg-muted rounded-md font-mono text-sm break-all">
                    {generateSecret.data?.secret}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="setup-code">2. Entrez le code à 6 chiffres</Label>
                  <Input
                    id="setup-code"
                    type="text"
                    maxLength={6}
                    placeholder="000000"
                    value={setupCode}
                    onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, ''))}
                  />
                </div>

                <div className="flex gap-2">
                  <Button 
                    onClick={handleEnable}
                    disabled={setupCode.length !== 6 || enable2FA.isPending}
                  >
                    {enable2FA.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Confirmer et activer
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={() => {
                      setShowSetup(false);
                      setSetupCode("");
                    }}
                  >
                    Annuler
                  </Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-green-600">
              <Shield className="h-4 w-4" />
              <span className="font-medium">2FA activé</span>
            </div>
            <p className="text-sm text-muted-foreground">
              Votre compte est protégé par l'authentification à deux facteurs.
            </p>
            
            <div className="space-y-2 pt-4 border-t">
              <Label htmlFor="disable-code">Entrez un code pour désactiver le 2FA</Label>
              <Input
                id="disable-code"
                type="text"
                maxLength={6}
                placeholder="000000"
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, ''))}
              />
              <Button 
                variant="destructive"
                onClick={handleDisable}
                disabled={disableCode.length !== 6 || disable2FA.isPending}
              >
                {disable2FA.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Désactiver le 2FA
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
