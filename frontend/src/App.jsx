import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import AboutPage from './pages/AboutPage'
import DictionaryPage from './pages/DictionaryPage'
import HomePage from './pages/HomePage'
import LearnPage from './pages/LearnPage'
import TranslatePage from './pages/TranslatePage'

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/tarjima" element={<TranslatePage initialMode="text" />} />
        <Route path="/matn" element={<TranslatePage initialMode="text" />} />
        <Route path="/kamera" element={<TranslatePage initialMode="camera" />} />
        <Route path="/organish" element={<LearnPage />} />
        <Route path="/lugat" element={<DictionaryPage />} />
        <Route path="/haqida" element={<AboutPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}
