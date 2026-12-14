import type { Metadata } from "next"
import Link from "next/link"
import { sourceRequest } from "@/lib/api"
import type { StoreData } from "@/lib/storefront"
import OrderNotifications from "./order-notifications"
import { StoreProvider } from "./store-provider"
import { StoreHeader } from "./store-header"
import { CompareBar } from "./store-products"
import "./globals.css"
import "./experience.css"
import "./storefront.css"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "FarmaPOS | Catálogo de farmacia", description: "Encuentra productos de farmacia, solicita tu pedido y paga al retirar." }

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  let initial: StoreData = { products: [], colecciones: [], retiro: null }
  let error = ""
  try {
    const result = await sourceRequest("products", "GET")
    if (result.status !== 200 || !Array.isArray(result.data.products)) throw new Error()
    initial = { products: result.data.products, colecciones: result.data.colecciones ?? [], retiro: result.data.retiro ?? null }
  } catch { error = "No pudimos consultar los productos de FarmaPOS en este momento." }

  return <html lang="es" data-scroll-behavior="smooth"><body>
    <a className="skip-link" href="#contenido">Ir al contenido</a>
    <StoreProvider initial={initial} initialError={error}>
      <StoreHeader />
      <OrderNotifications />
      <main id="contenido" tabIndex={-1}>{children}</main>
      <CompareBar />
      <footer className="site-footer"><div className="shell footer-inner"><Link href="/"><strong>FarmaPOS Catálogo</strong></Link><span>Solicita en línea · Paga al retirar</span><Link href="/pedidos">Consulta tu pedido</Link></div></footer>
    </StoreProvider>
  </body></html>
}
