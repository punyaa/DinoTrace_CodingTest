import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Mira Video Studio',
  description: 'Submit and follow generated video requests.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <div className="topbarContent">
            <span className="brandMark" aria-hidden="true" />
            <span className="brandName">Mira</span>
            <span className="productName">Video Studio</span>
          </div>
        </header>
        <main>{children}</main>
      </body>
    </html>
  )
}
