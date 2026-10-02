import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AppProvider } from "@/components/AppContext";

export const metadata: Metadata = {
  title: "FBR Suite — Multi-Tenant POS & FBR Digital Invoicing",
  description: "POS, invoicing, inventory, ledger and FBR Pakistan digital invoicing for every workspace.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="theme-indigo">
      <body>
        <ThemeProvider>
          <AppProvider>{children}</AppProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
