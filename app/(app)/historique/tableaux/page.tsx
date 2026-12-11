import { redirect } from "next/navigation";

/** Ancienne vue « Tableaux » : le registre des relevés est désormais un seul tableau */
export default function Tableaux() {
  redirect("/historique");
}
