import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "DisasterShield-AI | AI Disaster Prediction & Emergency Response",
  description:
    "AI-powered disaster risk prediction, spatial hazard monitoring, emergency alerts, and response coordination dashboard.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full dark antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#050b1a] text-slate-100">
        {children}
      </body>
    </html>
  );
}
