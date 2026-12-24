import { useEffect } from "react";
import { BrowserRouter, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider } from "./auth";
import AskWidget from "./components/AskWidget";
import ErrorBoundary from "./components/ErrorBoundary";
import ScoreTicker from "./components/ScoreTicker";
import Footer from "./components/Footer";
import Header from "./components/Header";
import RequireRole from "./components/RequireRole";
import { ThemeProvider } from "./theme";
import AdminPage from "./pages/AdminPage";
import ArticlePage from "./pages/ArticlePage";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import MatchesPage from "./pages/MatchesPage";
import MatchPage from "./pages/MatchPage";
import NewsPage from "./pages/NewsPage";
import NotFound from "./pages/NotFound";
import TeamPage from "./pages/TeamPage";
import TournamentPage from "./pages/TournamentPage";
import TournamentsPage from "./pages/TournamentsPage";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Layout() {
  const { pathname } = useLocation();
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <ScrollToTop />
      <Header />
      <ScoreTicker />
      <main id="main">
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <Footer />
      <AskWidget />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="matches" element={<MatchesPage />} />
              <Route path="match/:id" element={<MatchPage />} />
              <Route path="tournaments" element={<TournamentsPage />} />
              <Route path="tournaments/:slug" element={<TournamentPage />} />
              <Route path="teams/:id" element={<TeamPage />} />
              <Route path="news" element={<NewsPage />} />
              <Route path="news/:id" element={<ArticlePage />} />
              <Route path="login" element={<LoginPage />} />
              <Route
                path="admin"
                element={
                  <RequireRole role="admin">
                    <AdminPage />
                  </RequireRole>
                }
              />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
