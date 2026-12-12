import ControlPlan from "@/components/ControlPlan";
import type { Msg } from "@/components/ui";

export default async function PlanNuisibles({ searchParams }: { searchParams: Msg }) {
  return <ControlPlan kind="nuisibles" path="/plan/nuisibles" m={await searchParams} />;
}
