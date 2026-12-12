import { requireUser } from "@/lib/auth";
import MenuContent from "@/components/MenuContent";

/** Page Menu (le menu s'ouvre aussi en plein écran depuis le bouton ☰ de l'en-tête) */
export default async function Menu() {
  await requireUser();
  return (
    <>
      <h1>Menu</h1>
      <MenuContent />
    </>
  );
}
