import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  createVercount,
  DEFAULT_DISPLAY_COUNTER_DATA,
  toDisplayCounterData,
  type DisplayCounterData,
} from "@vercount/core";

const VercountContext = createContext<DisplayCounterData | null>(null);
const getServerSnapshot = () => null;

type Props = {
  pathname: string;
  children: ReactNode;
};

export function VercountProvider({ pathname, children }: Props) {
  const [owner] = useState(() => createVercount());
  const snapshot = useSyncExternalStore(
    owner.subscribe,
    owner.getSnapshot,
    getServerSnapshot,
  );

  useEffect(() => {
    void owner.visit(pathname);
  }, [owner, pathname]);

  const data =
    snapshot?.pathname === pathname
      ? toDisplayCounterData(snapshot.data)
      : DEFAULT_DISPLAY_COUNTER_DATA;

  return (
    <VercountContext.Provider value={data}>{children}</VercountContext.Provider>
  );
}

export function useVercount() {
  const data = useContext(VercountContext);
  if (!data) {
    throw new Error("useVercount must be used within VercountProvider");
  }
  return data;
}
