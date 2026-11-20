import { db } from "../src/lib/db";
import bcrypt from "bcryptjs";
import { DEFAULT_ROLES, EDITABLE_DEFAULT_ROLES, PERMISSIONS } from "../src/lib/permissions";
import { LEADERSHIP_POSTS } from "../src/lib/leadership";

const list = (a: string[]) => JSON.stringify(a);

async function seedRbac() {
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await db.permission.upsert({ where: { key }, update: { description }, create: { key, description } });
  }
  const perms = await db.permission.findMany();
  const byKey = new Map(perms.map((p) => [p.key, p.id]));
  for (const r of DEFAULT_ROLES) {
    const role = await db.role.upsert({ where: { key: r.key }, update: { name: r.name, description: r.description }, create: { key: r.key, name: r.name, description: r.description, isSystem: true } });
    await db.rolePermission.deleteMany({ where: { roleId: role.id } });
    await db.rolePermission.createMany({ data: r.permissions.map((p) => ({ roleId: role.id, permissionId: byKey.get(p)! })) });
  }
  // Editable roles: create once with their starting permissions; admins own them after that.
  // (A migration may already have created the row before any permission existed: give it its starting set then.)
  for (const r of EDITABLE_DEFAULT_ROLES) {
    const role = await db.role.upsert({ where: { key: r.key }, update: {}, create: { key: r.key, name: r.name, description: r.description, isSystem: false } });
    if (await db.rolePermission.count({ where: { roleId: role.id } })) continue;
    await db.rolePermission.createMany({ data: r.permissions.map((p) => ({ roleId: role.id, permissionId: byKey.get(p)! })) });
  }
}

async function seedStructure() {
  // Exactly three divisions. Names/descriptions are placeholders until the society supplies the real ones
  // (edit them in Admin → Website → Divisions). There is intentionally no API to add or remove divisions.
  for (const [i, n] of ["One", "Two", "Three"].entries()) {
    await db.division.upsert({
      where: { slug: `division-${i + 1}` },
      update: {},
      create: { slug: `division-${i + 1}`, name: `Division ${n}`, tagline: "Name to be announced", description: "Placeholder — the official name, purpose and responsibilities of this division will be published here once supplied by the society.", sortOrder: i },
    });
  }
  const cats = ["Artificial Intelligence", "Machine Learning", "Deep Learning", "LLMs", "Agentic AI", "Backend and Systems", "Research Papers", "Computer Science"];
  for (const [i, name] of cats.entries()) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    await db.category.upsert({ where: { slug }, update: {}, create: { slug, name, sortOrder: i } });
  }
  if ((await db.leadershipEntry.count()) === 0) {
    await db.leadershipEntry.createMany({
      data: LEADERSHIP_POSTS.map((title, i) => ({ group: "leadership", name: "To be announced", title, sortOrder: i, year: new Date().getFullYear() })),
    });
  }
  if ((await db.applicationField.count()) === 0) {
    await db.applicationField.create({ data: { key: "heard_about", label: "How did you hear about CORTEX?", type: "select", options: list(["Friend or senior", "Social media", "Faculty", "Campus event", "Other"]), required: false, sortOrder: 0 } });
  }
}

async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@cortex.local").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? "";
  if (!password) throw new Error("Set SEED_ADMIN_PASSWORD before running the database seed.");
  if (password.length < 10 || password.length > 128 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error("SEED_ADMIN_PASSWORD must be 10–128 characters and contain a letter and a number.");
  }
  let user = await db.user.findUnique({ where: { email } });
  if (!user) {
    user = await db.user.create({
      data: { email, passwordHash: await bcrypt.hash(password, 12), emailVerifiedAt: new Date(), membershipStatus: "approved", profile: { create: { slug: "cortex-admin", displayName: "CORTEX Admin", bio: "Platform administrator.", onboardedAt: new Date() } } },
    });
    console.log(`Created administrator ${email} (password from SEED_ADMIN_PASSWORD) — change it after first login.`);
  }
  for (const key of ["user", "member", "admin"]) {
    const role = await db.role.findUniqueOrThrow({ where: { key } });
    if (!(await db.userRole.findFirst({ where: { userId: user.id, roleId: role.id } }))) await db.userRole.create({ data: { userId: user.id, roleId: role.id } });
  }
  return user;
}

const resources = [
  { slug: "attention-is-all-you-need", title: "Attention Is All You Need", publisher: "Vaswani et al. (Google Brain / Google Research)", url: "https://arxiv.org/abs/1706.03762", publishedOn: "2017-06-12", topic: "Transformers", tags: ["transformers", "attention", "nlp"], difficulty: "intermediate", readMinutes: 45, summary: "The paper that introduced the Transformer, replacing recurrence with self-attention. Read for the architecture diagram and the scaled dot-product attention formulation.", whyRead: "Almost every modern language model builds on this design; understanding it makes later papers far easier to follow.", prerequisites: "Linear algebra basics, familiarity with neural networks and sequence models.", featured: true },
  { slug: "building-effective-agents", title: "Building effective agents", publisher: "Anthropic", url: "https://www.anthropic.com/research/building-effective-agents", publishedOn: "2024-12-19", topic: "Agentic AI", tags: ["agents", "llms", "workflows"], difficulty: "intermediate", readMinutes: 20, summary: "A practical guide separating predictable workflows from open-ended agents, with patterns such as prompt chaining, routing and orchestrator-workers.", whyRead: "Gives a vocabulary and a set of simple, composable patterns before reaching for heavyweight agent frameworks.", prerequisites: "Experience calling an LLM API.", featured: true },
  { slug: "llm-powered-autonomous-agents", title: "LLM Powered Autonomous Agents", publisher: "Lilian Weng", url: "https://lilianweng.github.io/posts/2023-06-23-agent/", publishedOn: "2023-06-23", topic: "Agentic AI", tags: ["agents", "planning", "memory"], difficulty: "intermediate", readMinutes: 35, summary: "A survey of how planning, memory and tool use combine to make LLM-driven agents, with references to the key papers.", whyRead: "A well-organised map of the agent literature that points to primary sources.", prerequisites: "Basic understanding of LLMs and prompting." },
  { slug: "retrieval-augmented-generation", title: "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks", publisher: "Lewis et al. (Facebook AI Research)", url: "https://arxiv.org/abs/2005.11401", publishedOn: "2020-05-22", topic: "LLMs", tags: ["rag", "retrieval", "nlp"], difficulty: "advanced", readMinutes: 40, summary: "Introduces RAG: combining a parametric seq2seq model with a non-parametric retriever over a document index.", whyRead: "The origin of the retrieval-plus-generation pattern now common in production LLM applications.", prerequisites: "Transformers, basic information retrieval." },
  { slug: "training-compute-optimal-llms", title: "Training Compute-Optimal Large Language Models", publisher: "Hoffmann et al. (Google DeepMind)", url: "https://arxiv.org/abs/2203.15556", publishedOn: "2022-03-29", topic: "LLMs", tags: ["scaling-laws", "training", "llms"], difficulty: "advanced", readMinutes: 50, summary: "Shows that for a fixed compute budget, model size and training tokens should be scaled together, and introduces Chinchilla.", whyRead: "Changed how labs think about the trade-off between parameters and data.", prerequisites: "Comfort with training curves and loss scaling." },
  { slug: "the-illustrated-transformer", title: "The Illustrated Transformer", publisher: "Jay Alammar", url: "https://jalammar.github.io/illustrated-transformer/", publishedOn: "2018-06-27", topic: "Transformers", tags: ["transformers", "visual", "tutorial"], difficulty: "beginner", readMinutes: 25, summary: "A step-by-step visual walk-through of the Transformer, from embeddings to multi-head attention and the decoder.", whyRead: "The friendliest first pass before attempting the original paper.", prerequisites: "Basic neural network intuition.", featured: true },
  { slug: "spinning-up-in-deep-rl", title: "Spinning Up in Deep RL", publisher: "OpenAI", url: "https://spinningup.openai.com/", publishedOn: "2018-11-08", topic: "Reinforcement Learning", tags: ["rl", "tutorial", "policy-gradients"], difficulty: "intermediate", readMinutes: 120, summary: "An educational resource covering RL terminology, key algorithms and how to read and reproduce research.", whyRead: "A structured, code-backed introduction to modern deep reinforcement learning.", prerequisites: "Python, PyTorch or TensorFlow basics, probability." },
];

type RM = { slug: string; title: string; description: string; topic: string; difficulty: string; prerequisites?: string; estimatedHours: number; featured?: boolean; stages: { title: string; description?: string; topics: { title: string; description?: string; minutes?: number; resources: [string, string, string][] }[] }[] };
const roadmaps: RM[] = [
  {
    slug: "python-for-machine-learning", title: "Python for Machine Learning", description: "Get fluent in the Python and scientific-computing stack used in almost every ML project.", topic: "Python", difficulty: "beginner", estimatedHours: 25, featured: true,
    stages: [
      { title: "Python fundamentals", description: "Language basics you will use every day.", topics: [
        { title: "Syntax, data types and control flow", minutes: 180, description: "Variables, lists, dicts, loops and conditionals.", resources: [["docs", "The Python Tutorial", "https://docs.python.org/3/tutorial/"]] },
        { title: "Functions, modules and packages", minutes: 150, resources: [["docs", "Modules — Python tutorial", "https://docs.python.org/3/tutorial/modules.html"]] },
        { title: "Practice: text-processing script", minutes: 120, description: "Write a script that counts word frequencies in a text file.", resources: [["project", "Mini-project: word-frequency counter", ""]] },
      ] },
      { title: "The scientific Python stack", description: "Numerical arrays, tables and plots.", topics: [
        { title: "NumPy arrays", minutes: 150, resources: [["docs", "NumPy: the absolute basics for beginners", "https://numpy.org/doc/stable/user/absolute_beginners.html"]] },
        { title: "pandas for data wrangling", minutes: 180, resources: [["docs", "10 minutes to pandas", "https://pandas.pydata.org/docs/user_guide/10min.html"]] },
        { title: "Plotting with Matplotlib", minutes: 90, resources: [["docs", "Matplotlib quick start guide", "https://matplotlib.org/stable/users/explain/quick_start.html"]] },
      ] },
    ],
  },
  {
    slug: "machine-learning-foundations", title: "Machine Learning Foundations", description: "From the maths you need to your first trained models and neural networks.", topic: "Machine Learning", difficulty: "beginner", prerequisites: "Comfortable with Python and basic school-level mathematics.", estimatedHours: 60, featured: true,
    stages: [
      { title: "Mathematics essentials", topics: [
        { title: "Linear algebra intuition", minutes: 240, resources: [["video", "Essence of linear algebra — 3Blue1Brown", "https://www.3blue1brown.com/topics/linear-algebra"]] },
        { title: "Probability and statistics", minutes: 300, resources: [["reading", "Statistics and probability — Khan Academy", "https://www.khanacademy.org/math/statistics-probability"]] },
      ] },
      { title: "Classical machine learning", topics: [
        { title: "Supervised learning with scikit-learn", minutes: 300, resources: [["docs", "scikit-learn: supervised learning", "https://scikit-learn.org/stable/supervised_learning.html"]] },
        { title: "Model evaluation and selection", minutes: 180, resources: [["docs", "scikit-learn: model selection and evaluation", "https://scikit-learn.org/stable/model_selection.html"]] },
        { title: "Mini-project: tabular prediction", minutes: 240, description: "Pick an open dataset, build a baseline, and report cross-validated results.", resources: [["project", "Mini-project: tabular prediction", ""]] },
      ] },
      { title: "Neural networks", topics: [
        { title: "How neural networks learn", minutes: 150, resources: [["video", "Neural networks — 3Blue1Brown", "https://www.3blue1brown.com/topics/neural-networks"]] },
        { title: "Build backpropagation from scratch", minutes: 300, resources: [["video", "Neural Networks: Zero to Hero — Andrej Karpathy", "https://karpathy.ai/zero-to-hero.html"]] },
        { title: "Training models in PyTorch", minutes: 240, resources: [["docs", "PyTorch tutorials", "https://pytorch.org/tutorials/"]] },
      ] },
    ],
  },
  {
    slug: "transformers-and-llms", title: "Transformers and LLMs", description: "Understand the architecture behind modern language models, then build with them: retrieval, tools and agents.", topic: "LLMs", difficulty: "intermediate", prerequisites: "Machine Learning Foundations, PyTorch basics.", estimatedHours: 45,
    stages: [
      { title: "The Transformer", topics: [
        { title: "Self-attention, step by step", minutes: 120, resources: [["reading", "The Illustrated Transformer", "https://jalammar.github.io/illustrated-transformer/"], ["paper", "Attention Is All You Need", "https://arxiv.org/abs/1706.03762"]] },
        { title: "Build a small GPT", minutes: 300, resources: [["video", "Neural Networks: Zero to Hero — Andrej Karpathy", "https://karpathy.ai/zero-to-hero.html"]] },
      ] },
      { title: "Working with LLMs", topics: [
        { title: "Using pretrained models", minutes: 240, resources: [["docs", "Hugging Face LLM course", "https://huggingface.co/learn/llm-course"]] },
        { title: "Retrieval-augmented generation", minutes: 180, resources: [["paper", "Retrieval-Augmented Generation (Lewis et al.)", "https://arxiv.org/abs/2005.11401"]] },
        { title: "Agents and tool use", minutes: 150, resources: [["reading", "Building effective agents — Anthropic", "https://www.anthropic.com/research/building-effective-agents"]] },
      ] },
    ],
  },
];

const POSTS = [
  { slug: "a-mental-model-for-self-attention", title: "A mental model for self-attention", category: "deep-learning", tags: ["transformers", "attention"], featured: true, content: `Self-attention can feel like magic until you see it as **a soft lookup table**.\n\nEvery token produces three vectors: a *query* ("what am I looking for?"), a *key* ("what do I contain?") and a *value* ("what do I pass on if selected?"). The model compares each query with every key, turns the scores into weights with a softmax, and returns the weighted sum of the values.\n\n## Why it works\n\n- It lets any position read from any other position in a single step, so long-range relationships do not have to survive many recurrent steps.\n- The computation is a few matrix multiplications, which parallelise well on GPUs.\n\n## A tiny sketch\n\n\`\`\`python\nimport numpy as np\n\ndef attention(Q, K, V):\n    scores = Q @ K.T / np.sqrt(K.shape[-1])\n    weights = np.exp(scores - scores.max(-1, keepdims=True))\n    weights /= weights.sum(-1, keepdims=True)\n    return weights @ V\n\`\`\`\n\n## What to try next\n\nPrint the \`weights\` matrix for a short sentence and see which tokens attend to which. Then read the original paper with this picture in mind.`, refs: [{ title: "Attention Is All You Need", url: "https://arxiv.org/abs/1706.03762" }, { title: "The Illustrated Transformer", url: "https://jalammar.github.io/illustrated-transformer/" }] },
  { slug: "how-to-read-your-first-research-paper", title: "How to read your first research paper", category: "research-papers", tags: ["research", "learning"], featured: false, content: `Research papers are not written to be read front to back. A three-pass approach saves hours.\n\n## Pass 1 — five minutes\n\nRead the title, abstract, introduction's last paragraph, section headings and conclusion. Decide: *is this relevant to what I am trying to do?*\n\n## Pass 2 — an hour\n\nLook at every figure and table before the text around it. Skim the method, ignoring proofs. Write down the claim in one sentence.\n\n## Pass 3 — only if it matters\n\nRe-derive the key equations or re-implement the main idea. If you cannot, note exactly where you got stuck: that is your reading list.\n\n> Tip: keep a running note per paper — claim, method, evidence, and one thing you doubt.\n\nCome back to the **Research Radar** for papers curated by the society, sorted by difficulty.`, refs: [{ title: "How to Read a Paper — S. Keshav", url: "https://blizzard.cs.uwaterloo.ca/keshav/home/Papers/data/07/paper-reading.pdf" }] },
];

function excerpt(md: string) {
  return md.replace(/```[\s\S]*?```/g, " ").replace(/[#>*_`]/g, "").replace(/\s+/g, " ").trim().slice(0, 170).replace(/\s+\S*$/, "") + "…";
}

async function seedContent(adminId: string) {
  if ((await db.resource.count()) === 0) {
    for (const r of resources) await db.resource.create({ data: { ...r, tags: list(r.tags), publishedOn: new Date(r.publishedOn), createdById: adminId, status: "published" } });
  }
  if ((await db.roadmap.count()) === 0) {
    for (const r of roadmaps) {
      const rm = await db.roadmap.create({ data: { slug: r.slug, title: r.title, description: r.description, topic: r.topic, difficulty: r.difficulty, prerequisites: r.prerequisites, estimatedHours: r.estimatedHours, featured: !!r.featured, status: "published", createdById: adminId } });
      for (const [si, s] of r.stages.entries()) {
        const stage = await db.roadmapStage.create({ data: { roadmapId: rm.id, title: s.title, description: s.description, sortOrder: si } });
        for (const [ti, t] of s.topics.entries()) {
          const topic = await db.roadmapTopic.create({ data: { stageId: stage.id, title: t.title, description: t.description, estimatedMinutes: t.minutes, sortOrder: ti } });
          await db.topicResource.createMany({ data: t.resources.map(([kind, title, url], i) => ({ topicId: topic.id, kind, title, url: url || null, sortOrder: i })) });
        }
      }
    }
  }
  if ((await db.post.count()) === 0) {
    for (const p of POSTS) {
      const category = await db.category.findUnique({ where: { slug: p.category } });
      const post = await db.post.create({ data: { slug: p.slug, title: p.title, content: p.content, excerpt: excerpt(p.content), references: JSON.stringify(p.refs), status: "published", featured: p.featured, authorId: adminId, categoryId: category?.id, publishedAt: new Date() } });
      for (const name of p.tags) {
        const tag = await db.tag.upsert({ where: { slug: name }, update: {}, create: { slug: name, name } });
        await db.postTag.create({ data: { postId: post.id, tagId: tag.id } });
      }
      await db.postRevision.create({ data: { postId: post.id, title: p.title, content: p.content, editorId: adminId } });
    }
  }
  if ((await db.problem.count()) === 0) {
    await db.problem.create({
      data: {
        slug: "find-label-noise-in-a-small-image-dataset", title: "Find label noise in a small image dataset", approval: "approved", difficulty: "intermediate", suggestedById: adminId,
        description: "Real datasets contain mislabeled examples. Given a small public image-classification dataset, build a method that ranks training examples by how likely their label is wrong, and show that removing the top-ranked examples improves test accuracy.",
        whyMatters: "Label noise silently caps model quality, and cleaning data is often cheaper than collecting more.",
        expectedOutcome: "A notebook or repository with the method, an evaluation against injected noise, and a short write-up of what worked and what did not.",
        concepts: list(["Loss-based filtering", "Cross-validation", "Confidence calibration"]), skills: list(["Python", "PyTorch or scikit-learn", "Experiment design"]),
        resources: "Search for 'confident learning' and 'noisy labels' surveys; start from a small dataset such as CIFAR-10 subsets.",
        direction: "Start with out-of-fold predicted probabilities, then compare against a loss-ranking baseline.",
      },
    });
  }
}

async function main() {
  if (!process.env.SEED_ADMIN_PASSWORD) throw new Error("Set SEED_ADMIN_PASSWORD before running the database seed.");
  await seedRbac();
  await seedStructure();
  const admin = await seedAdmin();
  await seedContent(admin.id);
  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
