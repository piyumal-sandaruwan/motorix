import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CatalogImage } from '../catalog/CatalogImage';
import { X } from 'lucide-react';
import { errorMessage } from '../../api/client';
import {
  catalog,
  fitment,
  singular,
  vehicleName,
  type Entry,
  type Section,
  type Vehicle,
  type Category,
} from './catalog';

interface Props {
  section: Section;
  entry?: Entry;
  vehicles: Vehicle[];
  categories: Category[];
  close: () => void;
  saved: () => void;
}
export function Editor({
  section,
  entry,
  vehicles,
  categories,
  close,
  saved,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const product = entry && 'sku' in entry ? entry : undefined;
  const category = entry && 'image' in entry ? entry : undefined;
  const vehicle = entry && 'make' in entry ? entry : undefined;
  const selected =
    product?.fitments.map((v) => JSON.stringify(fitment(v))) ?? [];
  const options = [
    ...new Set([
      ...vehicles.map((v) => JSON.stringify(fitment(v))),
      ...selected,
    ]),
  ];
  const isProduct = section === 'products';
  const [urls, setUrls] = useState(
    product?.images.join('\n') ?? category?.image ?? '',
  );
  const images = urls
    .split(/\r?\n/)
    .map((v) => v.trim())
    .filter(Boolean);
  const [uploading, setUploading] = useState(false);
  async function upload(files: File[]) {
    if (!files.length) return;
    if (isProduct && images.length + files.length > 10)
      return setError('Use up to 10 images.');
    if (files.some((file) => file.size > 5 * 1024 * 1024))
      return setError('Images must be 5 MB or smaller.');
    setUploading(true);
    setError('');
    try {
      const paths = isProduct ? [...images] : [];
      for (const file of files) {
        const { path } = await catalog.upload(
          file,
          isProduct ? 'product' : 'asset',
        );
        paths.push(path);
        setUrls(paths.join('\n'));
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  }
  const imagePicker = (
    <div className="wide mx-uploads">
      <label>
        {isProduct ? 'Upload product images' : 'Upload category image'}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple={isProduct}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            void upload(files);
          }}
        />
      </label>
      <small role="status">
        {uploading
          ? 'Uploading…'
          : 'JPEG, PNG or WebP · 5 MB each. Files upload immediately. Save to attach them.'}
      </small>
      <label>
        {isProduct ? 'Image URLs (one per line)' : 'Image URL (optional)'}
        {isProduct ? (
          <textarea
            name="images"
            value={urls}
            onChange={(e) => setUrls(e.target.value)}
          />
        ) : (
          <input
            name="image"
            value={urls}
            maxLength={500}
            onChange={(e) => setUrls(e.target.value)}
          />
        )}
      </label>
      <div>
        {images.slice(0, 10).map((url, i) => (
          <button
            type="button"
            key={i}
            aria-label={'Remove image ' + (i + 1)}
            onClick={() => setUrls(images.filter((_, n) => i !== n).join('\n'))}
          >
            <CatalogImage alt={'Image ' + (i + 1)} src={url} />
            <X size={16} />
          </button>
        ))}
      </div>
    </div>
  );
  function field(name: string, label: string, max: number, min = 1) {
    const value = entry
      ? Object.entries(entry).find(([key]) => key === name)?.[1]
      : '';
    return (
      <label>
        {label}
        <input
          name={name}
          required={!!min}
          minLength={min}
          maxLength={max}
          defaultValue={value ?? ''}
          pattern={name === 'slug' ? '[a-z0-9]+(-[a-z0-9]+)*' : undefined}
          title={
            name === 'slug'
              ? 'Use lowercase letters, numbers and single hyphens'
              : undefined
          }
        />
      </label>
    );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || uploading) return;
    const data = new FormData(event.currentTarget);
    const read = (key: string) => String(data.get(key) ?? '').trim();
    const name = read('name'),
      description = read('description'),
      slug = read('slug');
    const identifiers = entry ? {} : { slug };
    let body: object;
    if (section === 'vehicles') {
      body = {
        make: read('make'),
        model: read('model'),
        year: Number(read('year')),
        engine: read('engine') || null,
        chassis_code: read('chassis_code') || null,
      };
    } else if (section === 'categories') {
      body = {
        name,
        description,
        ...identifiers,
        image: read('image') || null,
      };
    } else {
      const fitments = data
        .getAll('fitments')
        .map((value) => fitment(JSON.parse(String(value))));
      if (images.length > 10 || fitments.length > 100)
        return setError('Use up to 10 images and 100 vehicles.');
      const fields = {
        name,
        description,
        brand: read('brand'),
        category_slug: read('category_slug'),
        price_lkr: Number(read('price_lkr')),
        stock: Number(read('stock')),
        active: data.has('active'),
        images,
        fitments,
      };
      if (product) {
        // Only send changes so unrelated edits cannot overwrite live stock.
        body = Object.fromEntries(
          Object.entries(fields).filter(([key, value]) =>
            key === 'fitments'
              ? selected.length !== fitments.length ||
                fitments.some((v) => !selected.includes(JSON.stringify(v)))
              : JSON.stringify(value) !==
                JSON.stringify(product[key as keyof typeof fields]),
          ),
        );
        if (!Object.keys(body).length) return close();
      } else
        body = {
          ...fields,
          slug,
          sku: read('sku'),
          part_number: read('part_number'),
        };
    }
    setSaving(true);
    setError('');
    try {
      await catalog.save(section, body, entry?.id);
      saved();
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  }
  return (
    <dialog
      className="mx-editor"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving && !uploading) close();
      }}
      aria-labelledby="editor-heading"
    >
      <form onSubmit={submit}>
        <div className="mx-bar">
          <h2 id="editor-heading">
            {entry ? 'Edit' : 'Add'} {singular[section]}
          </h2>
          <button
            className="icon-btn"
            type="button"
            disabled={saving || uploading}
            onClick={close}
            aria-label="Close editor"
          >
            <X />
          </button>
        </div>
        <fieldset disabled={saving || uploading} className="mx-fields">
          {section === 'vehicles' ? (
            <>
              {field('make', 'Make', 60)}
              {field('model', 'Model', 80)}
              <label>
                Year
                <input
                  name="year"
                  type="number"
                  min="1950"
                  max="2100"
                  required
                  defaultValue={vehicle?.year}
                />
              </label>
              {field('engine', 'Engine (optional)', 80, 0)}
              {field('chassis_code', 'Chassis code (optional)', 80, 0)}
              {vehicle && (
                <small className="wide">
                  Existing product fitments keep their original vehicle details.
                  Update affected products separately.
                </small>
              )}
            </>
          ) : (
            <>
              {field('name', 'Name', isProduct ? 160 : 100, 2)}
              {entry && 'slug' in entry ? (
                <label>
                  Slug
                  <input readOnly value={entry.slug} />
                </label>
              ) : (
                field('slug', 'Slug (e.g. brake-pads)', isProduct ? 180 : 80, 2)
              )}
              {isProduct && (
                <>
                  {product ? (
                    <small className="wide">
                      SKU {product.sku} · Part number {product.part_number}
                    </small>
                  ) : (
                    <>
                      {field('sku', 'SKU', 60, 2)}
                      {field('part_number', 'Part number', 80, 2)}
                    </>
                  )}
                  {field('brand', 'Brand', 100)}
                  <label>
                    Category
                    <select
                      name="category_slug"
                      required
                      defaultValue={product?.category_slug ?? ''}
                    >
                      <option value="">Select category</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Price (LKR)
                    <input
                      type="number"
                      min="1"
                      name="price_lkr"
                      required
                      defaultValue={product?.price_lkr}
                    />
                  </label>
                  <label>
                    Stock
                    <input
                      type="number"
                      min="0"
                      name="stock"
                      required
                      defaultValue={product?.stock ?? 0}
                    />
                  </label>
                </>
              )}
              <label className="wide">
                Description{!isProduct && ' (optional)'}
                <textarea
                  name="description"
                  required={isProduct}
                  minLength={isProduct ? 5 : 0}
                  maxLength={isProduct ? 5000 : 500}
                  defaultValue={product?.description ?? category?.description}
                />
              </label>
              {isProduct ? (
                <>
                  {imagePicker}
                  <fieldset className="wide mx-fit">
                    <legend>Compatible vehicles</legend>
                    {options.map((v) => (
                      <label className="mx-check" key={v}>
                        <input
                          type="checkbox"
                          name="fitments"
                          defaultChecked={selected.includes(v)}
                          value={v}
                        />
                        {vehicleName(JSON.parse(v))}
                      </label>
                    ))}
                    {!options.length && (
                      <small>
                        Add vehicles in the Vehicles tab to assign fitments.
                      </small>
                    )}
                  </fieldset>
                  <label className="mx-check wide">
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={product?.active ?? true}
                    />
                    Active in catalogue
                  </label>
                </>
              ) : (
                imagePicker
              )}
            </>
          )}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="mx-end">
          <button
            className="button"
            type="button"
            disabled={saving || uploading}
            onClick={close}
          >
            Cancel
          </button>
          <button className="button primary" disabled={saving || uploading}>
            {saving ? 'Saving…' : 'Save ' + singular[section]}
          </button>
        </div>
      </form>
    </dialog>
  );
}
