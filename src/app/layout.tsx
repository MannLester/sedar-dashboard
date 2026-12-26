import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { IntroSplash } from "@/components/intro-splash";
import "./globals.css";
import "./sidebar.css";
import "./page-shell.css";

export const metadata: Metadata = {
  title: "Sedar Dashboard",
};

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], display: "swap" });

/* Runs synchronously while the HTML parses, before the first paint: the navy
   intro splash appears only on the first document of a browser session.
   Reloads skip it (the flag is already stored) and client-side navigations
   never re-run it. The exit timers fade it out even if hydration never
   completes, so a broken bundle cannot strand the overlay. */
const introScript = `(function(){try{
  var r=document.documentElement,s=window.sessionStorage;
  var st=s.getItem("sedar-intro");
  var reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(st==="seen")return;
  if(reduce){if(st==="pending")s.setItem("sedar-intro","seen");return}
  s.setItem("sedar-intro","pending");
  r.setAttribute("data-intro","1");
  setTimeout(function(){r.classList.add("intro-exit")},1400);
  setTimeout(function(){try{s.setItem("sedar-intro","seen")}catch(e){}r.removeAttribute("data-intro");r.classList.remove("intro-exit")},1850);
}catch(e){}})()`;

/* Also runs before the first paint: mirrors the saved sidebar preference
   onto <html> so the loading skeleton opens wide or stays collapsed exactly
   like the shell will, without waiting for hydration to read localStorage. */
const sidebarScript = `(function(){try{
  if(localStorage.getItem("sedar-sidebar-collapsed")==="true")document.documentElement.classList.add("sidebar-skeleton-collapsed");
}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: introScript }} />
        <script dangerouslySetInnerHTML={{ __html: sidebarScript }} />
      </head>
      <body className={jakarta.className}>
        <IntroSplash />
        {children}
      </body>
    </html>
  );
}
