import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import PaymentPage from "./PaymentPage";

const TablePaymentPage = () => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    let shouldReplace = false;

    if (searchParams.get("from") !== "table_charge") {
      searchParams.set("from", "table_charge");
      shouldReplace = true;
    }

    const rawMode = String(searchParams.get("mode") ?? "")
      .trim()
      .toLowerCase();
    if (rawMode !== "edit" && rawMode !== "view") {
      searchParams.set("mode", "edit");
      shouldReplace = true;
    }

    if (!shouldReplace) return;

    navigate(
      {
        pathname: location.pathname,
        search: `?${searchParams.toString()}`,
      },
      { replace: true },
    );
  }, [location.pathname, location.search, navigate]);

  return <PaymentPage />;
};

export default TablePaymentPage;
