/**
 * CodeByTushu Content Generator & Manager
 */

const fs = require('fs');
const path = require('path');

const CALENDAR_PATH = path.join(__dirname, 'content-calendar.json');

function getCalendar() {
  if (!fs.existsSync(CALENDAR_PATH)) return [];
  return JSON.parse(fs.readFileSync(CALENDAR_PATH, 'utf8'));
}

function listPosts() {
  const posts = getCalendar();
  console.log(`\n📅 CodeByTushu Content Calendar (${posts.length} posts planned):\n`);
  posts.forEach(p => {
    console.log(`  [${p.day}] [${p.category}] ${p.title}`);
  });
  console.log('\n💡 Tip: Open "templates/index.html" in your browser to preview or download any post in 1080x1350 HD!\n');
}

function showPost(id) {
  const posts = getCalendar();
  const post = posts.find(p => p.id == id || p.day.toLowerCase() === `day ${id}`);
  if (!post) {
    console.log(`❌ Post with ID ${id} not found.`);
    return;
  }

  console.log('='.repeat(60));
  console.log(`📌 ${post.day.toUpperCase()} | CATEGORY: ${post.category} (${post.badge})`);
  console.log(`🎯 Title: ${post.title}`);
  console.log(`💡 Subtitle: ${post.subtitle}`);
  console.log('-'.repeat(60));
  console.log('💻 Code:');
  console.log(post.code);
  console.log('-'.repeat(60));
  console.log('📝 Caption & Hashtags:');
  console.log(post.caption);
  console.log('='.repeat(60));
}

const args = process.argv.slice(2);
if (args[0] === 'list') {
  listPosts();
} else if (args[0] === 'show') {
  showPost(args[1] || 1);
} else {
  console.log('CodeByTushu Content CLI:');
  console.log('  node generator.js list        - List all 30 planned posts');
  console.log('  node generator.js show <id>   - Show code, caption & hashtags for post');
}
