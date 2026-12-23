import type { Metadata } from "next";
import DialogHost from "@/components/Dialog";
import { Inter } from "next/font/google";
import Footer from "@/components/Footer";
import Nav from "@/components/Nav";
import KeyGate from "@/components/KeyGate";
import UpdateBanner from "@/components/UpdateBanner";
import { DriveAutoSave } from "@/components/DriveSync";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Higgsview — AI Video Generator",
  description: "Free AI video & image studio: every top model at raw Kie.ai prices",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <UpdateBanner />
        <Nav />
        <KeyGate>{children}</KeyGate>
        <DialogHost />
        <DriveAutoSave />
        <Footer />
      </body>
    </html>
  );
}
