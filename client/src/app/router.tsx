import { createBrowserRouter } from "react-router";

import { Layout } from "./layout";

/** One placeholder route until Task 1a adds /login, /register, etc. */
export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      {
        index: true,
        element: <div>Inventory Manager — scaffold boots.</div>,
      },
    ],
  },
]);
