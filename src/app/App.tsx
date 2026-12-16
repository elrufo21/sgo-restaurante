import { GlobalDialog } from "@/components/common/GlobalDialog";
import { InputHistoryGuard } from "./InputHistoryGuard";
import { NumberInputGuard } from "./NumberInputGuard";
import "../shared/styles/app.css";
import Router from "./routes";

function App() {
  return (
    <>
      <InputHistoryGuard />
      <NumberInputGuard />
      <GlobalDialog />
      <Router />
    </>
  );
}

export default App;
