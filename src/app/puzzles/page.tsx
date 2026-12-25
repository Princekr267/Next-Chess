import { redirect } from "next/navigation";

/** Puzzles are a tab of the Play page; old links still arrive here. */
export default function PuzzlesPage() {
  redirect("/play?mode=puzzles");
}
