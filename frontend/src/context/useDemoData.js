import { useContext } from "react";
import { DemoDataContext } from "./demoDataStore";

export function useDemoData() {
    const context = useContext(DemoDataContext);
    if (!context) {
        throw new Error("useDemoData must be used inside DemoDataProvider");
    }
    return context;
}
