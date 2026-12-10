import { ProductCatalog } from '@/components/product-catalog';

export function ShopScreen() {
  return (
    <section className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-8 sm:py-7 xl:px-14">
      <div className="flex flex-col gap-2 rounded-xl bg-[#eaf4ff] px-5 py-5 sm:px-7.5 sm:py-6.25">
        <p className="text-[11px] font-bold leading-4.5 text-[#005db8]">
          DESK SUPPLY&nbsp;&nbsp;/&nbsp;&nbsp;THE SHOP
        </p>
        <h1 className="text-[28px] font-bold leading-9 text-[#192432] sm:text-[32px] sm:leading-10 xl:text-[37px] xl:leading-11">
          Everyday desk essentials
        </h1>
        <p className="text-sm leading-5.25 text-[#526173]">
          Find what you need for a more comfortable, productive workspace.
        </p>
      </div>
      <ProductCatalog />
    </section>
  );
}
