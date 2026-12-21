import type { Metadata } from "next";
import { Outfit, JetBrains_Mono } from "next/font/google";
import "./landing.css";

const outfit = Outfit({
    subsets: ["latin"],
    variable: "--font-outfit",
    weight: ["300", "400", "500", "600"],
});

const jetbrainsMono = JetBrains_Mono({
    subsets: ["latin"],
    variable: "--font-jetbrains",
    weight: ["400", "500", "700"],
});

export const metadata: Metadata = {
    title: "PRMPTR: somebody on your side, in your ear",
    description:
        "prmptr hears everyone in the room, keeps track of who said what, and helps you say the right thing in your own words.",
};

export default function LandingLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    return (
        <div className={`${outfit.variable} ${jetbrainsMono.variable}`}>
            {children}
        </div>
    );
}
