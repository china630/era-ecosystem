import { redirect } from "next/navigation";

export default function LegacyLabUnmatchedRedirect() {
  redirect("/lis/unmatched");
}