import { RECEIVER_URL } from './apply-form-pages.harness.js';

/**
 * A field with suggestions as the boards draw it: typing shows the options that contain the text, a click takes one
 * and closes the list. The options of a field are in its `data-options`, separated by `|`
 *
 * @type {string}
 */
const SUGGESTIONS_SCRIPT = `
document.querySelectorAll('[data-options]').forEach(field => {
  field.addEventListener('input', () => {
    document.querySelectorAll('[data-list]').forEach(list => list.remove());

    const typed = field.value.toLowerCase();
    const options = field.dataset.options.split('|').filter(option => typed !== '' && option.toLowerCase().includes(typed));

    if (options.length === 0) {
      return;
    }

    const list = document.createElement('div');

    list.dataset.list = '';
    list.setAttribute('role', 'listbox');
    options.forEach(option => {
      const item = document.createElement('div');

      item.textContent = option;
      item.setAttribute('role', 'option');
      item.className = field.dataset.optionClass ?? '';
      item.addEventListener('click', () => {
        field.value = option;
        list.remove();
      });
      list.append(item);
    });
    field.after(list);
  });
});
`;

/**
 * The application form of a Greenhouse posting: the name, e-mail, country, phone, city, resume and the questions of
 * the company, LinkedIn, GitHub and a website among them. Its script comes a moment later and wipes what was typed
 * before it, as React does when it takes a form drawn on the server over
 *
 * @param {object} options
 * @param {boolean} [options.github] The form asks for GitHub
 *
 * @returns {string}
 */
export function greenhouseForm({ github = true }: { readonly github?: boolean } = {}): string {
  return `<!doctype html><html><body>
<form method="post" enctype="multipart/form-data" action="${RECEIVER_URL}">
  <label for="first_name">First Name</label><input id="first_name" name="first_name" type="text">
  <label for="last_name">Last Name</label><input id="last_name" name="last_name" type="text">
  <label for="email">Email</label><input id="email" name="email" type="text">
  <label for="country">Country</label><input id="country" name="country" type="text" data-options="Israel|Italy|Ukraine">
  <label for="phone">Phone</label><input id="phone" name="phone" type="tel">
  <label for="candidate-location">Location (City)</label>
  <input id="candidate-location" name="location" type="text" data-options="Haifa, Haifa District, Israel|Tel Aviv, Israel">
  <label for="resume">Resume/CV</label><input id="resume" name="resume" type="file">
  <label for="question_1">LinkedIn Profile</label><input id="question_1" name="linkedin" type="text">
  ${github ? '<label for="question_2">GitHub</label><input id="question_2" name="github" type="text">' : ''}
  <label for="question_3">Website</label><input id="question_3" name="website" type="text">
</form>
<script>${SUGGESTIONS_SCRIPT}</script>
<script async src="/app.js"></script>
</body></html>`;
}

/**
 * The script of the Greenhouse form: it takes the form over and wipes it
 *
 * @type {string}
 */
export const GREENHOUSE_APP_SCRIPT = `document.querySelector('form').reset();`;

/**
 * The form page of a Lever posting. The resume goes first: Lever reads it and fills the name and the e-mail with its
 * guesses. The location takes only a place it suggests
 *
 * @type {string}
 */
export const LEVER_FORM = `<!doctype html><html><body>
<form method="post" enctype="multipart/form-data" action="${RECEIVER_URL}">
  <input type="file" name="resume">
  <input type="text" name="name">
  <input type="email" name="email">
  <input type="text" name="phone">
  <input type="text" name="location" data-options="Haifa, Israel|Tel Aviv, Israel" data-option-class="dropdown-location">
  <input type="text" name="urls[LinkedIn]">
  <input type="text" name="urls[GitHub]">
  <input type="text" name="urls[Portfolio]">
</form>
<script>${SUGGESTIONS_SCRIPT}</script>
<script>
document.querySelector('input[name="resume"]').addEventListener('change', () => {
  setTimeout(() => {
    document.querySelector('input[name="name"]').value = 'O. Kovalenko';
    document.querySelector('input[name="email"]').value = 'guess@example.org';
  }, 200);
});
</script>
</body></html>`;

/**
 * Address of the form of a Comeet posting, drawn in a frame
 *
 * @type {string}
 */
export const COMEET_FRAME_URL = 'https://www.comeet.co/jobs/fabrikam/A1.00B/apply';

/**
 * The form of a Comeet posting inside its frame: the name, e-mail, phone, resume and a website
 *
 * @type {string}
 */
export const COMEET_FORM = `<!doctype html><html><body>
<form method="post" enctype="multipart/form-data" action="${RECEIVER_URL}">
  <input type="text" name="firstName">
  <input type="text" name="lastName">
  <input type="email" name="email">
  <input type="tel" name="phone">
  <input type="file" name="cv">
  <input type="url" name="website">
</form>
</body></html>`;

/**
 * The page of a Comeet posting: the form frame appears on a click of "Apply for this job"
 *
 * @type {string}
 */
export const COMEET_POSITION = `<!doctype html><html><body>
<h1>Backend Developer</h1>
<button type="button">Apply for this job</button>
<script>
document.querySelector('button').addEventListener('click', () => {
  const frame = document.createElement('iframe');

  frame.src = '${COMEET_FRAME_URL}?position=C2.D41';
  frame.width = '600';
  frame.height = '600';
  document.body.append(frame);
});
</script>
</body></html>`;

/**
 * Address of the Greenhouse form embedded in a career page
 *
 * @type {string}
 */
export const GREENHOUSE_EMBED_URL = 'https://job-boards.greenhouse.io/embed/job_app';

/**
 * A career page of a company with the form of a board embedded in a frame
 *
 * @param {string} frameURL
 * @param {string} [frameId]
 *
 * @returns {string}
 */
export function careerPage(frameURL: string, frameId = ''): string {
  return `<!doctype html><html><body>
<h1>Backend Developer</h1>
<p>About the role.</p>
<iframe ${frameId ? `id="${frameId}"` : ''} src="${frameURL}" width="600" height="900"></iframe>
</body></html>`;
}

/**
 * A career page of a company with no form of a board
 *
 * @type {string}
 */
export const PLAIN_CAREER_PAGE = `<!doctype html><html><body><h1>Backend Developer</h1><a href="mailto:jobs@example.com">Apply</a></body></html>`;
