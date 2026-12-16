-- Schéma PostgreSQL de SnackFlow (structure seule, aucune donnée).
--
-- Vous n'avez rien à faire : au premier démarrage, l'application crée ces tables
-- toute seule si la base est vide, puis applique les mises à jour suivantes
-- (voir server/migrations.ts).
--
-- Ce fichier est généré : il reflète drizzle/schema.ts.

--
-- PostgreSQL database dump
--



SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.categories (
    id integer NOT NULL,
    "snackId" integer NOT NULL,
    name text NOT NULL,
    description text,
    "displayOrder" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: categories_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.categories_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: categories_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.categories_id_seq OWNED BY public.categories.id;


--
-- Name: customer_loyalty; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_loyalty (
    id integer NOT NULL,
    "snackId" integer NOT NULL,
    "customerEmail" text NOT NULL,
    "customerPhone" text,
    "customerName" text NOT NULL,
    points integer DEFAULT 0 NOT NULL,
    "totalEarned" integer DEFAULT 0 NOT NULL,
    "totalSpent" integer DEFAULT 0 NOT NULL,
    "ordersCount" integer DEFAULT 0 NOT NULL,
    "lastOrderAt" timestamp without time zone,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: customer_loyalty_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.customer_loyalty_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: customer_loyalty_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.customer_loyalty_id_seq OWNED BY public.customer_loyalty.id;


--
-- Name: email_configs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.email_configs (
    id integer NOT NULL,
    "snackId" integer NOT NULL,
    provider text DEFAULT 'default'::text NOT NULL,
    "smtpHost" text,
    "smtpPort" integer,
    "smtpSecure" boolean DEFAULT true,
    "smtpUser" text,
    "smtpPassword" text,
    "apiKey" text,
    "fromEmail" text NOT NULL,
    "fromName" text NOT NULL,
    "replyToEmail" text,
    "isActive" boolean DEFAULT false NOT NULL,
    "lastTestedAt" timestamp without time zone,
    "testStatus" text,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: email_configs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.email_configs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: email_configs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.email_configs_id_seq OWNED BY public.email_configs.id;


--
-- Name: loyalty_programs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.loyalty_programs (
    id integer NOT NULL,
    "snackId" integer NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    name text NOT NULL,
    description text,
    "pointsPerEuro" integer DEFAULT 10 NOT NULL,
    "welcomePoints" integer DEFAULT 0 NOT NULL,
    "minOrderAmount" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: loyalty_programs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.loyalty_programs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: loyalty_programs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.loyalty_programs_id_seq OWNED BY public.loyalty_programs.id;


--
-- Name: loyalty_rewards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.loyalty_rewards (
    id integer NOT NULL,
    "snackId" integer NOT NULL,
    name text NOT NULL,
    description text,
    "pointsCost" integer NOT NULL,
    type text NOT NULL,
    value integer NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "displayOrder" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: loyalty_rewards_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.loyalty_rewards_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: loyalty_rewards_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.loyalty_rewards_id_seq OWNED BY public.loyalty_rewards.id;


--
-- Name: loyalty_transactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.loyalty_transactions (
    id integer NOT NULL,
    "customerLoyaltyId" integer NOT NULL,
    "snackId" integer NOT NULL,
    "orderId" integer,
    points integer NOT NULL,
    type text NOT NULL,
    description text NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: loyalty_transactions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.loyalty_transactions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: loyalty_transactions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.loyalty_transactions_id_seq OWNED BY public.loyalty_transactions.id;


--
-- Name: marketing_opt_outs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.marketing_opt_outs (
    id integer NOT NULL,
    "snackId" integer NOT NULL,
    "customerEmail" text NOT NULL,
    "optedOutAt" timestamp without time zone DEFAULT now() NOT NULL,
    reason text
);


--
-- Name: marketing_opt_outs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.marketing_opt_outs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: marketing_opt_outs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.marketing_opt_outs_id_seq OWNED BY public.marketing_opt_outs.id;


--
-- Name: opening_hours; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.opening_hours (
    id integer NOT NULL,
    "snackId" integer NOT NULL,
    "dayOfWeek" integer NOT NULL,
    "openTime" text NOT NULL,
    "closeTime" text NOT NULL,
    "isClosed" boolean DEFAULT false NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: opening_hours_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.opening_hours_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: opening_hours_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.opening_hours_id_seq OWNED BY public.opening_hours.id;


--
-- Name: order_item_supplements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_item_supplements (
    id integer NOT NULL,
    "orderItemId" integer NOT NULL,
    "supplementName" text NOT NULL,
    "supplementPrice" integer NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: order_item_supplements_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.order_item_supplements_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: order_item_supplements_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.order_item_supplements_id_seq OWNED BY public.order_item_supplements.id;


--
-- Name: order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_items (
    id integer NOT NULL,
    "orderId" integer NOT NULL,
    "productId" integer NOT NULL,
    "productName" text NOT NULL,
    quantity integer NOT NULL,
    "unitPrice" integer NOT NULL,
    subtotal integer NOT NULL,
    "isPrepared" boolean DEFAULT false NOT NULL,
    comment text,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: order_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.order_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: order_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.order_items_id_seq OWNED BY public.order_items.id;


--
-- Name: orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.orders (
    id integer NOT NULL,
    "snackId" integer NOT NULL,
    "orderNumber" text NOT NULL,
    "customerName" text NOT NULL,
    "customerPhone" text,
    "customerEmail" text,
    "pickupTime" timestamp without time zone NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    "totalAmount" integer NOT NULL,
    notes text,
    "refusalReason" text,
    "paymentId" text,
    "orderType" text DEFAULT 'pickup'::text NOT NULL,
    "deliveryAddress" text,
    "deliveryCost" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "paymentProvider" text,
    "paymentStatus" text DEFAULT 'none'::text NOT NULL,
    "paymentRef" text,
    "paymentUrl" text,
    "promoCodeId" integer,
    "discountAmount" integer DEFAULT 0 NOT NULL,
    "loyaltyRewardId" integer,
    "loyaltyPointsSpent" integer DEFAULT 0 NOT NULL,
    "loyaltyDiscount" integer DEFAULT 0 NOT NULL,
    "isManual" boolean DEFAULT false NOT NULL
);


--
-- Name: orders_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.orders_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.orders_id_seq OWNED BY public.orders.id;


--
-- Name: product_supplements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_supplements (
    id integer NOT NULL,
    "productId" integer NOT NULL,
    "supplementId" integer NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: product_supplements_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.product_supplements_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: product_supplements_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.product_supplements_id_seq OWNED BY public.product_supplements.id;


--
-- Name: product_variants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_variants (
    id integer NOT NULL,
    "productId" integer NOT NULL,
    name text NOT NULL,
    "priceModifier" integer DEFAULT 0 NOT NULL,
    "displayOrder" integer DEFAULT 0 NOT NULL,
    "isAvailable" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: product_variants_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.product_variants_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: product_variants_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.product_variants_id_seq OWNED BY public.product_variants.id;


--
-- Name: products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.products (
    id integer NOT NULL,
    "snackId" integer NOT NULL,
    "categoryId" integer NOT NULL,
    name text NOT NULL,
    description text,
    price integer NOT NULL,
    "imageUrl" text,
    "isAvailable" boolean DEFAULT true NOT NULL,
    "displayOrder" integer DEFAULT 0 NOT NULL,
    "maxOptions" integer DEFAULT 0 NOT NULL,
    "maxSauces" integer DEFAULT 0 NOT NULL,
    "maxSupplements" integer DEFAULT 0 NOT NULL,
    "promoPrice" integer,
    "promoStartDate" timestamp without time zone,
    "promoEndDate" timestamp without time zone,
    "isDailySpecial" boolean DEFAULT false NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: products_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.products_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: products_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.products_id_seq OWNED BY public.products.id;


--
-- Name: promo_code_usage; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.promo_code_usage (
    id integer NOT NULL,
    "promoCodeId" integer NOT NULL,
    "orderId" integer NOT NULL,
    "snackId" integer NOT NULL,
    "customerEmail" text NOT NULL,
    "discountAmount" integer NOT NULL,
    "usedAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: promo_code_usage_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.promo_code_usage_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: promo_code_usage_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.promo_code_usage_id_seq OWNED BY public.promo_code_usage.id;


--
-- Name: promo_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.promo_codes (
    id integer NOT NULL,
    "snackId" integer NOT NULL,
    code text NOT NULL,
    description text,
    type text NOT NULL,
    value integer NOT NULL,
    "usageLimit" integer,
    "usagePerCustomer" integer DEFAULT 1 NOT NULL,
    "usedCount" integer DEFAULT 0 NOT NULL,
    "minOrderAmount" integer DEFAULT 0 NOT NULL,
    "validFrom" timestamp without time zone NOT NULL,
    "validUntil" timestamp without time zone,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: promo_codes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.promo_codes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: promo_codes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.promo_codes_id_seq OWNED BY public.promo_codes.id;


--
-- Name: snacks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.snacks (
    id integer NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    description text,
    address text,
    phone text,
    email text,
    "logoUrl" text,
    siret text,
    tva text,
    "legalName" text,
    "legalText" text,
    "cguText" text,
    "isActive" boolean DEFAULT true NOT NULL,
    "ownerId" integer NOT NULL,
    "maxOrdersPerSlot" integer DEFAULT 5 NOT NULL,
    "prepDelayMinutes" integer DEFAULT 0 NOT NULL,
    "themeColor" text DEFAULT '#fb575d'::text,
    "deliveryEnabled" boolean DEFAULT false NOT NULL,
    "deliveryMaxKm" integer DEFAULT 5 NOT NULL,
    "deliveryBasePrice" integer DEFAULT 200 NOT NULL,
    "deliveryPricePerKm" integer DEFAULT 100 NOT NULL,
    "deliveryMinOrder" integer DEFAULT 1000 NOT NULL,
    "restaurantLat" text,
    "restaurantLng" text,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "paymentProvider" text DEFAULT 'none'::text NOT NULL,
    "paymentMode" text DEFAULT 'onsite'::text NOT NULL,
    "paymentSecretKey" text,
    "paymentPublicKey" text,
    "autoRefuseMinutes" integer DEFAULT 10 NOT NULL
);


--
-- Name: snacks_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.snacks_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: snacks_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.snacks_id_seq OWNED BY public.snacks.id;


--
-- Name: supplements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.supplements (
    id integer NOT NULL,
    "snackId" integer NOT NULL,
    name text NOT NULL,
    type text DEFAULT 'supplement'::text NOT NULL,
    price integer NOT NULL,
    "isAvailable" boolean DEFAULT true NOT NULL,
    "displayOrder" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: supplements_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.supplements_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: supplements_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.supplements_id_seq OWNED BY public.supplements.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id integer NOT NULL,
    "openId" text,
    name text,
    email text,
    password text,
    "loginMethod" text,
    role text DEFAULT 'user'::text NOT NULL,
    "snackId" integer,
    "twoFactorSecret" text,
    "twoFactorEnabled" boolean DEFAULT false NOT NULL,
    "failedLoginAttempts" integer DEFAULT 0 NOT NULL,
    "lockedUntil" timestamp without time zone,
    "lastFailedLogin" timestamp without time zone,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "lastSignedIn" timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: categories id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories ALTER COLUMN id SET DEFAULT nextval('public.categories_id_seq'::regclass);


--
-- Name: customer_loyalty id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_loyalty ALTER COLUMN id SET DEFAULT nextval('public.customer_loyalty_id_seq'::regclass);


--
-- Name: email_configs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_configs ALTER COLUMN id SET DEFAULT nextval('public.email_configs_id_seq'::regclass);


--
-- Name: loyalty_programs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loyalty_programs ALTER COLUMN id SET DEFAULT nextval('public.loyalty_programs_id_seq'::regclass);


--
-- Name: loyalty_rewards id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loyalty_rewards ALTER COLUMN id SET DEFAULT nextval('public.loyalty_rewards_id_seq'::regclass);


--
-- Name: loyalty_transactions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loyalty_transactions ALTER COLUMN id SET DEFAULT nextval('public.loyalty_transactions_id_seq'::regclass);


--
-- Name: marketing_opt_outs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.marketing_opt_outs ALTER COLUMN id SET DEFAULT nextval('public.marketing_opt_outs_id_seq'::regclass);


--
-- Name: opening_hours id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opening_hours ALTER COLUMN id SET DEFAULT nextval('public.opening_hours_id_seq'::regclass);


--
-- Name: order_item_supplements id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_item_supplements ALTER COLUMN id SET DEFAULT nextval('public.order_item_supplements_id_seq'::regclass);


--
-- Name: order_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items ALTER COLUMN id SET DEFAULT nextval('public.order_items_id_seq'::regclass);


--
-- Name: orders id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders ALTER COLUMN id SET DEFAULT nextval('public.orders_id_seq'::regclass);


--
-- Name: product_supplements id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_supplements ALTER COLUMN id SET DEFAULT nextval('public.product_supplements_id_seq'::regclass);


--
-- Name: product_variants id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants ALTER COLUMN id SET DEFAULT nextval('public.product_variants_id_seq'::regclass);


--
-- Name: products id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products ALTER COLUMN id SET DEFAULT nextval('public.products_id_seq'::regclass);


--
-- Name: promo_code_usage id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.promo_code_usage ALTER COLUMN id SET DEFAULT nextval('public.promo_code_usage_id_seq'::regclass);


--
-- Name: promo_codes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.promo_codes ALTER COLUMN id SET DEFAULT nextval('public.promo_codes_id_seq'::regclass);


--
-- Name: snacks id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.snacks ALTER COLUMN id SET DEFAULT nextval('public.snacks_id_seq'::regclass);


--
-- Name: supplements id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplements ALTER COLUMN id SET DEFAULT nextval('public.supplements_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: categories categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (id);


--
-- Name: customer_loyalty customer_loyalty_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_loyalty
    ADD CONSTRAINT customer_loyalty_pkey PRIMARY KEY (id);


--
-- Name: email_configs email_configs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_configs
    ADD CONSTRAINT email_configs_pkey PRIMARY KEY (id);


--
-- Name: loyalty_programs loyalty_programs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loyalty_programs
    ADD CONSTRAINT loyalty_programs_pkey PRIMARY KEY (id);


--
-- Name: loyalty_programs loyalty_programs_snackId_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loyalty_programs
    ADD CONSTRAINT "loyalty_programs_snackId_key" UNIQUE ("snackId");


--
-- Name: loyalty_rewards loyalty_rewards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loyalty_rewards
    ADD CONSTRAINT loyalty_rewards_pkey PRIMARY KEY (id);


--
-- Name: loyalty_transactions loyalty_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loyalty_transactions
    ADD CONSTRAINT loyalty_transactions_pkey PRIMARY KEY (id);


--
-- Name: marketing_opt_outs marketing_opt_outs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.marketing_opt_outs
    ADD CONSTRAINT marketing_opt_outs_pkey PRIMARY KEY (id);


--
-- Name: opening_hours opening_hours_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.opening_hours
    ADD CONSTRAINT opening_hours_pkey PRIMARY KEY (id);


--
-- Name: order_item_supplements order_item_supplements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_item_supplements
    ADD CONSTRAINT order_item_supplements_pkey PRIMARY KEY (id);


--
-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);


--
-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);


--
-- Name: product_supplements product_supplements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_supplements
    ADD CONSTRAINT product_supplements_pkey PRIMARY KEY (id);


--
-- Name: product_variants product_variants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_pkey PRIMARY KEY (id);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);


--
-- Name: promo_code_usage promo_code_usage_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.promo_code_usage
    ADD CONSTRAINT promo_code_usage_pkey PRIMARY KEY (id);


--
-- Name: promo_codes promo_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.promo_codes
    ADD CONSTRAINT promo_codes_pkey PRIMARY KEY (id);


--
-- Name: snacks snacks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.snacks
    ADD CONSTRAINT snacks_pkey PRIMARY KEY (id);


--
-- Name: snacks snacks_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.snacks
    ADD CONSTRAINT snacks_slug_key UNIQUE (slug);


--
-- Name: supplements supplements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplements
    ADD CONSTRAINT supplements_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_openId_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT "users_openId_key" UNIQUE ("openId");


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: categories_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX categories_snackid_idx ON public.categories USING btree ("snackId");


--
-- Name: customer_loyalty_snackid_email_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_loyalty_snackid_email_idx ON public.customer_loyalty USING btree ("snackId", "customerEmail");


--
-- Name: customer_loyalty_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_loyalty_snackid_idx ON public.customer_loyalty USING btree ("snackId");


--
-- Name: email_configs_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX email_configs_snackid_idx ON public.email_configs USING btree ("snackId");


--
-- Name: loyalty_programs_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX loyalty_programs_snackid_idx ON public.loyalty_programs USING btree ("snackId");


--
-- Name: loyalty_rewards_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX loyalty_rewards_snackid_idx ON public.loyalty_rewards USING btree ("snackId");


--
-- Name: loyalty_transactions_customerloyaltyid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX loyalty_transactions_customerloyaltyid_idx ON public.loyalty_transactions USING btree ("customerLoyaltyId");


--
-- Name: loyalty_transactions_orderid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX loyalty_transactions_orderid_idx ON public.loyalty_transactions USING btree ("orderId");


--
-- Name: loyalty_transactions_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX loyalty_transactions_snackid_idx ON public.loyalty_transactions USING btree ("snackId");


--
-- Name: marketing_opt_outs_email_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX marketing_opt_outs_email_idx ON public.marketing_opt_outs USING btree ("customerEmail");


--
-- Name: marketing_opt_outs_snack_email_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX marketing_opt_outs_snack_email_idx ON public.marketing_opt_outs USING btree ("snackId", "customerEmail");


--
-- Name: marketing_opt_outs_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX marketing_opt_outs_snackid_idx ON public.marketing_opt_outs USING btree ("snackId");


--
-- Name: opening_hours_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX opening_hours_day_idx ON public.opening_hours USING btree ("dayOfWeek");


--
-- Name: opening_hours_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX opening_hours_snackid_idx ON public.opening_hours USING btree ("snackId");


--
-- Name: order_item_supplements_orderitemid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_item_supplements_orderitemid_idx ON public.order_item_supplements USING btree ("orderItemId");


--
-- Name: order_items_orderid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_items_orderid_idx ON public.order_items USING btree ("orderId");


--
-- Name: order_items_productid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_items_productid_idx ON public.order_items USING btree ("productId");


--
-- Name: orders_ordernumber_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX orders_ordernumber_idx ON public.orders USING btree ("orderNumber");


--
-- Name: orders_snackId_pickupTime_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "orders_snackId_pickupTime_idx" ON public.orders USING btree ("snackId", "pickupTime");


--
-- Name: orders_snackid_createdat_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX orders_snackid_createdat_idx ON public.orders USING btree ("snackId", "createdAt");


--
-- Name: orders_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX orders_snackid_idx ON public.orders USING btree ("snackId");


--
-- Name: orders_snackid_status_createdat_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX orders_snackid_status_createdat_idx ON public.orders USING btree ("snackId", status, "createdAt");


--
-- Name: orders_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX orders_status_idx ON public.orders USING btree (status);


--
-- Name: product_supplements_productid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX product_supplements_productid_idx ON public.product_supplements USING btree ("productId");


--
-- Name: product_supplements_supplementid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX product_supplements_supplementid_idx ON public.product_supplements USING btree ("supplementId");


--
-- Name: product_variants_productid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX product_variants_productid_idx ON public.product_variants USING btree ("productId");


--
-- Name: products_categoryid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX products_categoryid_idx ON public.products USING btree ("categoryId");


--
-- Name: products_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX products_snackid_idx ON public.products USING btree ("snackId");


--
-- Name: promo_code_usage_customeremail_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX promo_code_usage_customeremail_idx ON public.promo_code_usage USING btree ("customerEmail");


--
-- Name: promo_code_usage_orderid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX promo_code_usage_orderid_idx ON public.promo_code_usage USING btree ("orderId");


--
-- Name: promo_code_usage_promocodeid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX promo_code_usage_promocodeid_idx ON public.promo_code_usage USING btree ("promoCodeId");


--
-- Name: promo_code_usage_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX promo_code_usage_snackid_idx ON public.promo_code_usage USING btree ("snackId");


--
-- Name: promo_codes_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX promo_codes_code_idx ON public.promo_codes USING btree (code);


--
-- Name: promo_codes_snackid_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX promo_codes_snackid_code_idx ON public.promo_codes USING btree ("snackId", code);


--
-- Name: promo_codes_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX promo_codes_snackid_idx ON public.promo_codes USING btree ("snackId");


--
-- Name: snacks_ownerid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX snacks_ownerid_idx ON public.snacks USING btree ("ownerId");


--
-- Name: supplements_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX supplements_snackid_idx ON public.supplements USING btree ("snackId");


--
-- Name: users_snackid_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX users_snackid_idx ON public.users USING btree ("snackId");


--
-- PostgreSQL database dump complete
--


