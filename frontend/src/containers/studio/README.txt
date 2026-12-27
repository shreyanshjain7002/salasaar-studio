SALASAR STUDIO — Container 01 permanent logo patch

This patch makes the central plaque use only the permanent public image:
  public/assets/salasar-studio-logo.jpg

Files included:
- CentralLogoStage.tsx: loads the fixed public image directly with React Three Fiber useLoader. The dynamic logoUrl/admin/profile URL path and blank fallback material are removed.
- RoyalStudioScene.tsx: removes the logoUrl prop from this scene and stops passing it into the central stage.

Apply both files to the exact source folder where your current RoyalStudioScene.tsx and CentralLogoStage.tsx live. Keep the image at public/assets/salasar-studio-logo.jpg. Do not put these files in a new nested folder. Restart the Vite dev server and hard-refresh the page.

Only the Container 01 central-logo connection is changed.
