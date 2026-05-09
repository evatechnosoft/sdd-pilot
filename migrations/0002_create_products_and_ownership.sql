-- 0002_create_products_and_ownership.sql
-- Adds products and product_ownership tables, text search and optional vector embedding

BEGIN TRANSACTION;

-- Enable helpful extensions if available
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sku TEXT NULL,
  name TEXT NOT NULL,
  description TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Full-text search column
ALTER TABLE products ADD COLUMN IF NOT EXISTS textsearch tsvector;

-- Optional embedding vector column for semantic search (pgvector)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
    BEGIN
      ALTER TABLE products ADD COLUMN IF NOT EXISTS embedding vector(1536);
    EXCEPTION WHEN others THEN
      -- ignore if vector type not supported
      RAISE NOTICE 'vector type not available: %', SQLERRM;
    END;
  END IF;
END$$;

CREATE TABLE product_ownership (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  role TEXT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE (tenant_id, user_id, product_id)
);

-- Trigger to update tsvector
CREATE OR REPLACE FUNCTION products_set_textsearch()
RETURNS TRIGGER AS $$
BEGIN
  NEW.textsearch := to_tsvector('simple', coalesce(NEW.name, '') || ' ' || coalesce(NEW.description, ''));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_products_set_textsearch
BEFORE INSERT OR UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION products_set_textsearch();

-- Indexes
CREATE INDEX idx_products_tenant_name ON products (tenant_id, name);
CREATE INDEX idx_products_textsearch ON products USING GIN (textsearch);
CREATE INDEX idx_products_metadata_category ON products ((metadata->>'category'));
CREATE INDEX idx_product_ownership_user ON product_ownership (tenant_id, user_id);

COMMIT;
