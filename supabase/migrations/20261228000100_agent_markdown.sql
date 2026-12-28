-- Admin → AI agents: each agent's rules and custom context as Markdown, added to every call it makes.
alter table agent_configs
  add column if not exists rules_md text not null default '',
  add column if not exists context_md text not null default '';

-- Carry existing rule lists over as Markdown bullets.
update agent_configs
set rules_md = array_to_string(array(select '- ' || r from unnest(rules) as r), E'\n')
where rules_md = '' and coalesce(array_length(rules, 1), 0) > 0;

alter table agent_configs
  add constraint agent_configs_rules_md_len check (char_length(rules_md) <= 20000),
  add constraint agent_configs_context_md_len check (char_length(context_md) <= 40000);
