import { redirect } from "next/navigation";

// The inbox sends signed-out visitors on to /login.
export default function Home() {
  redirect("/inbox");
}
