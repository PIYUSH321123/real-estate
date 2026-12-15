import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "@/app/globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { CompanyProvider } from "@/components/marketing/CompanyContext";
import { SITE_CONFIG } from "@/config/site-config";

const inter = Inter({
    subsets: ["latin"],
    variable: "--font-sans",
});

function resolveMetadataBase(): URL | undefined {
    const raw = SITE_CONFIG.appUrl || process.env.NEXT_PUBLIC_APP_URL;
    if (!raw) return undefined;
    try {
        return new URL(raw);
    } catch {
        return undefined;
    }
}

export const metadata: Metadata = {
    metadataBase: resolveMetadataBase(),
    title: {
        default: SITE_CONFIG.brandName,
        template: `%s | ${SITE_CONFIG.brandName}`,
    },
    description: SITE_CONFIG.tagline,
    openGraph: {
        type: "website",
        siteName: SITE_CONFIG.brandName,
        title: SITE_CONFIG.brandName,
        description: SITE_CONFIG.tagline,
    },
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en" className={inter.variable} suppressHydrationWarning>
            <body>
                <ThemeProvider
                    attribute="class"
                    defaultTheme="light"
                    enableSystem={false}
                    forcedTheme="light"
                    disableTransitionOnChange
                >
                    <TooltipProvider>
                        <CompanyProvider>
                            {children}
                        </CompanyProvider>
                    </TooltipProvider>
                    <Toaster />
                </ThemeProvider>
            </body>
        </html>
    );
}
