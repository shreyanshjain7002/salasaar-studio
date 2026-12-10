/*
# Seed approved SALASAR STUDIO content

1. Purpose
Inserts the studio profile row, the five approved service categories with all 24
approved services, the five approved workflow stages, the ten approved clients,
default social links, and default site settings. Static, approved copy only —
no invented statistics.

2. Tables populated
- `studio_profile` (single row, id=1)
- `service_categories` (5 rows) + `services` (24 rows)
- `process_stages` (5 rows)
- `clients` (10 rows, slugs stable, used by the frontend)
- `social_links` (4 platforms, url NULL until configured)
- `site_settings` (contact placeholders)

3. Security
No RLS changes; policies and grants already exist from the schema migration.

4. Notes
- Fully idempotent: every insert is guarded with NOT EXISTS against stable keys.
- No fabricated data: all copy is from the approved master prompt.
*/

INSERT INTO studio_profile (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

INSERT INTO service_categories (name, display_order)
SELECT v.name, v.ord FROM (VALUES
  ('Creative & Digital Marketing', 1),
  ('Website Development & Digital Solutions', 2),
  ('Business Automation & Management Systems', 3),
  ('Business Consulting & Market Research', 4),
  ('Business Growth & Expansion', 5)
) AS v(name, ord)
WHERE NOT EXISTS (SELECT 1 FROM service_categories c WHERE c.name = v.name);

INSERT INTO services (category_id, name, display_order)
SELECT c.id, v.name, v.ord
FROM (VALUES
  ('Creative & Digital Marketing', 'Professional Video Shooting & Cinematography', 1),
  ('Creative & Digital Marketing', 'Graphic Design & Brand Creatives', 2),
  ('Creative & Digital Marketing', 'Professional Video Editing', 3),
  ('Creative & Digital Marketing', 'Social Media Management', 4),
  ('Creative & Digital Marketing', 'Digital Marketing & Content Strategy', 5),
  ('Website Development & Digital Solutions', 'Landing Page Development', 1),
  ('Website Development & Digital Solutions', 'Portfolio Website Development', 2),
  ('Website Development & Digital Solutions', 'Business Website Development', 3),
  ('Website Development & Digital Solutions', 'Custom Functional Website Development', 4),
  ('Website Development & Digital Solutions', 'Website Design & Development', 5),
  ('Business Automation & Management Systems', 'AI-Powered Chatbot Integration', 1),
  ('Business Automation & Management Systems', 'Inventory Management Systems', 2),
  ('Business Automation & Management Systems', 'Online Reservation & Booking Systems', 3),
  ('Business Automation & Management Systems', 'Business Process Automation', 4),
  ('Business Consulting & Market Research', 'One-on-One Business Consulting', 1),
  ('Business Consulting & Market Research', 'Market Research & Analysis', 2),
  ('Business Consulting & Market Research', 'Competitor Analysis', 3),
  ('Business Consulting & Market Research', 'Business Strategy & Planning', 4),
  ('Business Consulting & Market Research', 'Marketing Strategy Consultation', 5),
  ('Business Growth & Expansion', 'Business Performance Review', 1),
  ('Business Growth & Expansion', 'Growth Opportunities Analysis', 2),
  ('Business Growth & Expansion', 'Business Expansion Planning', 3),
  ('Business Growth & Expansion', 'Operational Improvement Strategies', 4),
  ('Business Growth & Expansion', 'Market Expansion Analysis', 5)
) AS v(category, name, ord)
JOIN service_categories c ON c.name = v.category
WHERE NOT EXISTS (SELECT 1 FROM services s WHERE s.name = v.name);

INSERT INTO process_stages (stage_number, title, description, display_order)
SELECT v.num, v.title, v.descr, v.ord FROM (VALUES
  (1, 'Discovery', 'Understand the business, its goals, audience and requirements.', 1),
  (2, 'Strategy & Planning', 'Develop the strategy, creative direction and project roadmap.', 2),
  (3, 'Design & Development', 'Transform the strategy into creative and functional solutions.', 3),
  (4, 'Testing & Refinement', 'Review, test and improve the work before delivery.', 4),
  (5, 'Launch & Growth', 'Launch the project and continue improving its performance.', 5)
) AS v(num, title, descr, ord)
WHERE NOT EXISTS (SELECT 1 FROM process_stages p WHERE p.stage_number = v.num);

INSERT INTO clients (name, slug, display_order, is_open)
SELECT v.name, v.slug, v.ord, v.is_open FROM (VALUES
  ('Kalyan Medicare', 'kalyan-medicare', 1, true),
  ('Gupta Industry', 'gupta-industry', 2, true),
  ('Diya Enterprises', 'diya-enterprises', 3, false),
  ('Argha Designer', 'argha-designer', 4, true),
  ('Shree Duggar', 'shree-duggar', 5, false),
  ('Oriya & by Bafna''s', 'oriya-by-bafnas', 6, true),
  ('Raj Gharna', 'raj-gharna', 7, false),
  ('Salasar Wedding Decor', 'salasar-wedding-decor', 8, true),
  ('Nakhrali Restaurent', 'nakhrali-restaurent', 9, false),
  ('IS AD', 'is-ad', 10, true)
) AS v(name, slug, ord, is_open)
WHERE NOT EXISTS (SELECT 1 FROM clients c WHERE c.slug = v.slug);

INSERT INTO social_links (platform, label, display_order)
SELECT v.platform, v.label, v.ord FROM (VALUES
  ('instagram', 'Instagram', 1),
  ('whatsapp', 'WhatsApp', 2),
  ('facebook', 'Facebook', 3),
  ('youtube', 'YouTube', 4)
) AS v(platform, label, ord)
ON CONFLICT (platform) DO NOTHING;

INSERT INTO site_settings (key, value) VALUES
  ('contact_name', 'Hardik Sharda'),
  ('contact_phone', ''),
  ('contact_email', ''),
  ('logo_url', '')
ON CONFLICT (key) DO NOTHING;