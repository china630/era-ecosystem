import { redirect } from "next/navigation";

export default function LegacyLisConnectorsRedirect() {
  redirect("/lis/connectors");
}