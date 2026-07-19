import { HashRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AppProvider } from './context/AppContext';
import { BooksPage } from './pages/BooksPage';
import { HomePage } from './pages/HomePage';
import { NewTreePage } from './pages/NewTreePage';
import { SettingsPage } from './pages/SettingsPage';
import { TreeDetailPage } from './pages/TreeDetailPage';

/** Hash routing keeps static hosting boring: every server request is index.html. */
export default function App() {
  return (
    <AppProvider>
      <HashRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
            <Route path="new" element={<NewTreePage />} />
            <Route path="books" element={<BooksPage />} />
            <Route path="tree/:treeId" element={<TreeDetailPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<HomePage />} />
          </Route>
        </Routes>
      </HashRouter>
    </AppProvider>
  );
}
