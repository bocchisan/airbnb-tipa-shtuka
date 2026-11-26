import { Suspense } from "react";
import { SearchScreen } from "./SearchScreen";

export default function Home() {
  return (
    <Suspense>
      <SearchScreen />
    </Suspense>
  );
}
