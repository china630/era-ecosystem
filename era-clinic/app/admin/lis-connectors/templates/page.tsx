import { redirect } from "next/navigation";

export default function LegacyLisDevicesRedirect() {
  redirect("/lis/devices");
}