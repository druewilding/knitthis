import config from "eslint-config-plus-prettier";

export default [
  ...config,
  // js-yaml comes from a script tag in index.html
  { languageOptions: { globals: { jsyaml: "readonly" } } },
];
