import { useState } from 'react';
import { CarFront, Search } from 'lucide-react';

import type { CatalogCategory, Vehicle, Filters } from '../../types/catalog';
export function VehicleFilter({
  onApply,
  categories,
  vehicles,
  initialCategory,
  initialVehicle,
}: {
  vehicles: Vehicle[];
  categories: CatalogCategory[];
  initialVehicle: Filters['vehicle'];
  initialCategory: string;
  onApply: (v: Filters['vehicle'], c: string) => void;
}) {
  const [make, setMake] = useState(initialVehicle?.make ?? '');
  const [model, setModel] = useState(initialVehicle?.model ?? '');
  const [year, setYear] = useState(initialVehicle?.year.toString() ?? '');
  const [variant, setVariant] = useState(
    initialVehicle?.engine || initialVehicle?.chassis_code
      ? JSON.stringify([
          initialVehicle.engine || '',
          initialVehicle.chassis_code || '',
        ])
      : '',
  );
  const variants = vehicles.filter(
    (v) => v.make === make && v.model === model && v.year === Number(year),
  );
  const selected = variants.find(
    (v) => JSON.stringify([v.engine || '', v.chassis_code || '']) === variant,
  );
  const [category, setCategory] = useState<string>(initialCategory);
  const makes = [...new Set(vehicles.map((v) => v.make))];
  const models = [
    ...new Set(vehicles.filter((v) => v.make === make).map((v) => v.model)),
  ];
  const years = [
    ...new Set(
      vehicles
        .filter((v) => v.make === make && v.model === model)
        .map((v) => v.year),
    ),
  ];
  return (
    <form
      id="garage"
      className="vehicle-filter"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(
          make && model && year
            ? {
                make,
                model,
                year: Number(year),
                ...(selected?.engine && { engine: selected.engine }),
                ...(selected?.chassis_code && {
                  chassis_code: selected.chassis_code,
                }),
              }
            : null,
          category,
        );
      }}
    >
      <div className="filter-intro">
        <CarFront size={30} />
        <div>
          <strong>Find your fit</strong>
          <small>Choose your vehicle</small>
        </div>
      </div>
      <label>
        Make
        <select
          value={make}
          onChange={(e) => {
            setMake(e.target.value);
            setVariant('');
            setModel('');
            setYear('');
          }}
        >
          <option value="">All makes</option>
          {makes.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label>
        Model
        <select
          value={model}
          disabled={!make}
          onChange={(e) => {
            setModel(e.target.value);
            setVariant('');
            setYear('');
          }}
        >
          <option value="">Select model</option>
          {models.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label>
        Year
        <select
          value={year}
          disabled={!model}
          onChange={(e) => {
            setYear(e.target.value);
            setVariant('');
          }}
        >
          <option value="">Select year</option>
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </label>
      <label>
        Category
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option>All</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <button className="button primary" disabled={!!make && (!model || !year)}>
        <Search size={17} /> Find parts
      </button>
      {variants.length > 1 && (
        <label className="vehicle-variant">
          Engine / chassis
          <select value={variant} onChange={(e) => setVariant(e.target.value)}>
            <option value="">All variants</option>
            {variants
              .filter((v) => v.engine || v.chassis_code)
              .map((v) => (
                <option
                  key={v.id}
                  value={JSON.stringify([v.engine || '', v.chassis_code || ''])}
                >
                  {[v.engine, v.chassis_code].filter(Boolean).join(' · ')}
                </option>
              ))}
          </select>
        </label>
      )}
    </form>
  );
}
