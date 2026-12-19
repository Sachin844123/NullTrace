"use client";
import { useState, useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import Landing from "./Landing";
import { Auth } from "./Forms";
const Workspace = dynamic(() => import("./Workspace"), {
  loading: () => (
    <div className="loading" role="status">
      Opening workspace…
    </div>
  ),
});
const publicPages = ["", "home", "workflow", "reports-info", "faq"];
export default function App() {
  const [client] = useState(() => new QueryClient());
  const [route, change] = useState("");
  useEffect(() => {
    function update() {
      const hash = location.hash.slice(1);
      change(hash);
      if (!publicPages.includes(hash) || !hash) window.scrollTo(0, 0);
      else
        requestAnimationFrame(() =>
          document.getElementById(hash)?.scrollIntoView(),
        );
    }
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return (
    <QueryClientProvider client={client}>
      {publicPages.includes(route) ? (
        <Landing />
      ) : route === "login" || route === "register" ? (
        <Auth key={route} signup={route === "register"} />
      ) : (
        <Workspace route={route} />
      )}
    </QueryClientProvider>
  );
}
