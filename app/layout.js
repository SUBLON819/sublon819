import './globals.css';
import RootLayoutClient from '@/components/RootLayoutClient';

export const metadata = {
  title: 'SUBLON819 - Executive Portal',
  description: 'ต่อลมหายใจคนรอเงินเดือน',
};

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body className="bg-[#F5F2EB] text-red-950 min-h-screen flex antialiased selection:bg-[#800000] selection:text-[#FFD700]">
        <RootLayoutClient>{children}</RootLayoutClient>
      </body>
    </html>
  );
}
