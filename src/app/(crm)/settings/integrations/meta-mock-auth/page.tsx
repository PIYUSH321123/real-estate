import { notFound } from "next/navigation";
import { MetaMockAuthClient } from "./meta-mock-auth-client";

export const dynamic = "force-dynamic";

export default function MetaMockAuthPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <MetaMockAuthClient />;
}
