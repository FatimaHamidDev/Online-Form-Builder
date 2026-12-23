/* ==========================================================
   Starter templates. Each one is a function so it creates
   fresh field ids every time it is loaded.
   ========================================================== */

const TEMPLATES = [
  {
    id: 'blank',
    name: 'Blank sheet',
    summary: 'Start from nothing and add fields yourself.',
    build: () => createForm({ title: 'Untitled form' }),
  },

  {
    id: 'job',
    name: 'Job application',
    summary: 'Three steps, a follow-up question that appears for “Other”, and a CV upload.',
    build: () => {
      const position = createField('select', {
        label: 'Which role are you applying for?',
        required: true,
        options: ['Frontend developer', 'Backend developer', 'Product designer', 'Other'],
      });
      return createForm({
        title: 'Join the team',
        description: 'Tell us a little about yourself. It takes about four minutes.',
        submitLabel: 'Send application',
        successMessage: 'Application received. We reply to everyone within five working days.',
        fields: [
          createField('heading', { label: 'About you' }),
          createField('text', { label: 'Full name', placeholder: 'Ayesha Khan', required: true, width: 'half' }),
          createField('email', { label: 'Email', required: true, width: 'half' }),
          createField('phone', { label: 'Phone', placeholder: '+92 300 1234567', width: 'half' }),
          createField('text', {
            label: 'Portfolio or LinkedIn',
            placeholder: 'https://',
            width: 'half',
            validation: { pattern: '^https?://.+', patternMessage: 'Start the link with http:// or https://' },
          }),
          createField('pagebreak', { label: 'The role' }),
          createField('heading', { label: 'The role' }),
          position,
          createField('text', {
            label: 'Which role do you have in mind?',
            required: true,
            logic: { fieldId: position.id, operator: 'equals', value: 'Other' },
          }),
          createField('radio', { label: 'How would you like to work?', options: ['Remote', 'Hybrid', 'On-site'], required: true }),
          createField('number', { label: 'Years of experience', width: 'half', validation: { min: 0, max: 50 } }),
          createField('date', { label: 'Earliest start date', width: 'half' }),
          createField('checkbox', { label: 'Skills you use every week', options: ['JavaScript', 'React', 'Node.js', 'SQL', 'Figma'] }),
          createField('pagebreak', { label: 'Last step' }),
          createField('heading', { label: 'Last step' }),
          createField('textarea', {
            label: 'Why do you want to join us?',
            help: 'A few honest sentences are better than a polished essay.',
            required: true,
            validation: { minLength: 40, maxLength: 600 },
          }),
          createField('file', { label: 'CV', help: 'PDF or Word, up to 5 MB.', required: true, accept: '.pdf,.doc,.docx' }),
        ],
      });
    },
  },

  {
    id: 'contact',
    name: 'Contact form',
    summary: 'Name, email, topic and message — the classic.',
    build: () => createForm({
      title: 'Get in touch',
      description: 'We usually reply within one working day.',
      submitLabel: 'Send message',
      successMessage: 'Message sent. We’ll get back to you soon.',
      fields: [
        createField('text', { label: 'Your name', required: true, width: 'half' }),
        createField('email', { label: 'Email', required: true, width: 'half' }),
        createField('select', { label: 'What is it about?', options: ['A new project', 'Support', 'Partnership', 'Something else'] }),
        createField('textarea', { label: 'Message', required: true, validation: { maxLength: 1000 } }),
      ],
    }),
  },

  {
    id: 'event',
    name: 'Event registration',
    summary: 'Asks about dietary needs only for people attending in person.',
    build: () => {
      const attend = createField('radio', {
        label: 'How will you join?',
        options: ['In person', 'Online'],
        required: true,
      });
      return createForm({
        title: 'Developer meetup — registration',
        description: 'Saturday evening talks, food and conversation.',
        submitLabel: 'Register',
        successMessage: 'You’re registered. A confirmation is on its way.',
        fields: [
          createField('text', { label: 'Full name', required: true, width: 'half' }),
          createField('email', { label: 'Email', required: true, width: 'half' }),
          attend,
          createField('checkbox', {
            label: 'Dietary requirements',
            options: ['Vegetarian', 'Vegan', 'Gluten-free', 'No nuts'],
            logic: { fieldId: attend.id, operator: 'equals', value: 'In person' },
          }),
          createField('number', {
            label: 'Guests you’re bringing',
            width: 'half',
            validation: { min: 0, max: 3 },
            logic: { fieldId: attend.id, operator: 'equals', value: 'In person' },
          }),
          createField('select', { label: 'Talk you are most excited about', options: ['Scaling Node.js', 'Design systems', 'RAG in practice'] }),
        ],
      });
    },
  },

  {
    id: 'feedback',
    name: 'Customer feedback',
    summary: 'A star rating that asks “what went wrong?” for low scores.',
    build: () => {
      const rating = createField('rating', { label: 'How was your experience overall?', required: true });
      return createForm({
        title: 'How did we do?',
        description: 'Two minutes of your time helps us improve.',
        submitLabel: 'Send feedback',
        successMessage: 'Thank you for the feedback.',
        fields: [
          rating,
          createField('textarea', {
            label: 'What went wrong?',
            required: true,
            logic: { fieldId: rating.id, operator: 'less_than', value: '3' },
          }),
          createField('radio', { label: 'Would you recommend us to a friend?', options: ['Yes', 'Maybe', 'No'] }),
          createField('textarea', { label: 'Anything else?', placeholder: 'Optional' }),
        ],
      });
    },
  },
];
