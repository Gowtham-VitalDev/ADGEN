import { Outfit } from "next/font/google";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import Provider from "./provider";
import { Toaster } from "@/components/ui/sonner";



export const metadata = {
  title: "AI Video Ads Generator",
  description: "Generate professional AI video ads from text in seconds. Built by Gowtham Gokana.",
};

const outfit = Outfit({ subsets: ['latin'] })

export default function RootLayout({ children }) {
  return (
    <ClerkProvider>
      <html lang="en">
        <body
          className={outfit.className}
        >
          <Provider>
            {children}
            <Toaster />
          </Provider>

        </body>
      </html>
    </ClerkProvider>
  );
}
