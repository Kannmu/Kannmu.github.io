export default function renderPagesToolsImageStudioLlmsTxt({ site } = {}) {
  return `# Kannmu Image Studio

> Use a prompt to generate an image or attach a reference image to request an edit. Choose ZenMux + Gemini or GPT Image 2 and supply an API key for that service.

- [English tool](${new URL('/tools/image-studio/', site.url).href})
- [简体中文](${new URL('/tools/image-studio/zh/', site.url).href})

## Requests and browser storage

Leave Reference images empty to use Generate image. Adding a reference changes the submit button to Edit image. With GPT Image 2, you can also attach an edit mask. The chosen service processes the prompt and any attached images or mask. Check its model support, charges, and upload policy before submitting a request.

The browser stores the API key locally and uses it to authenticate requests. Image history is kept in this browser when local database storage is available. The tool does not publish a site dataset.
`;
}
