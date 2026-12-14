import { ProductDetail } from "./product-detail"

export default async function ProductPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ volver?: string | string[] }>
}) {
  const [{ id }, { volver }] = await Promise.all([params, searchParams])
  const back = typeof volver === "string" && (volver === "/buscar" || volver.startsWith("/buscar?")) ? volver : "/buscar"
  return <ProductDetail id={Number(id)} back={back} />
}
