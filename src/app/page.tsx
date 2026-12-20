import { TacticianHero } from "@/components/TacticianHero";
import { HowItWorks } from "@/components/how-it-works";
import { HomeSeasonView } from "@/components/themes/HomeSeasonView";

export default function Home() {
  return (
    <HomeSeasonView>
      <div className="flex flex-col flex-1 items-center justify-center font-sans w-full overflow-x-hidden">
        <TacticianHero />
        <HowItWorks />
      </div>
    </HomeSeasonView>
  );
}
