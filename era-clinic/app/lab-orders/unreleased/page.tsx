import { redirect } from "next/navigation";

export default function LegacyLabUnreleasedRedirect() {
  redirect("/lis/unreleased");
}