import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import AboutPage from './pages/AboutPage'
import CameraTranslatePage from './pages/CameraTranslatePage'
import DictionaryPage from './pages/DictionaryPage'
import HomePage from './pages/HomePage'
import LearnPage from './pages/LearnPage'
import TextToSignPage from './pages/TextToSignPage'

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/kamera" element={<CameraTranslatePage />} />
        <Route path="/matn" element={<TextToSignPage />} />
        <Route path="/organish" element={<LearnPage />} />
        <Route path="/lugat" element={<DictionaryPage />} />
        <Route path="/haqida" element={<AboutPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}
