export const LEGACY_PROJECT_KEY = "anki-card-devtool-project-v1";
export const PROJECTS_KEY = "anki-card-devtool-projects-v2";
export const ACTIVE_PROJECT_KEY = "anki-card-devtool-active-project-v2";

export const defaults = {
  front: `{{front}}`,
  back: `{{FrontSide}}
<hr id=answer>
{{back}}`,
  style: `.card {
  font-family: arial;
  font-size: 20px;
  text-align: center;
  color: black;
  background-color: white;
}`,
  data: {
    front: "What is the capital of France?",
    back: "Paris",
    tags: ["geography", "basic"],
  },
};
