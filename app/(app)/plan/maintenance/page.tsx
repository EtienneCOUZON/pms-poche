import ControlPlan from "@/components/ControlPlan";
import type { Msg } from "@/components/ui";

export default async function PlanMaintenance({ searchParams }: { searchParams: Msg }) {
  return <ControlPlan kind="maintenance" path="/plan/maintenance" m={await searchParams} />;
}
