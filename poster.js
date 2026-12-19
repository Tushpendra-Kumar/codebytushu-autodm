/**
 * CodeByTushu - Instagram Automated Graph API Publisher
 * Uses official Meta Graph API to securely publish posts to @codebytushu
 */

const fs = require('fs');
const path = require('path');

// Load configuration
function loadConfig() {
  const configPath = path.join(__dirname, 'config.json');
  if (!fs.existsSync(configPath)) {
    console.error('❌ Error: config.json not found!');
    console.log('👉 Please copy config.example.json to config.json and fill in your Meta API credentials.');
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

/**
 * Step 1: Create a media container on Instagram
 */
async function createMediaContainer(imageUrl, caption, config) {
  const { instagram_account_id, access_token, graph_api_version = 'v21.0' } = config.instagram;
  const endpoint = `https://graph.facebook.com/${graph_api_version}/${instagram_account_id}/media`;

  const params = new URLSearchParams({
    image_url: imageUrl,
    caption: caption,
    access_token: access_token
  });

  console.log('⏳ Uploading media container to Instagram...');
  const res = await fetch(`${endpoint}?${params.toString()}`, { method: 'POST' });
  const data = await res.json();

  if (data.error) {
    throw new Error(`Meta API Error (Create Media): ${data.error.message}`);
  }

  console.log(`✅ Media container created! Container ID: ${data.id}`);
  return data.id;
}

/**
 * Step 2: Publish the media container to the feed
 */
async function publishMediaContainer(creationId, config) {
  const { instagram_account_id, access_token, graph_api_version = 'v21.0' } = config.instagram;
  const endpoint = `https://graph.facebook.com/${graph_api_version}/${instagram_account_id}/media_publish`;

  const params = new URLSearchParams({
    creation_id: creationId,
    access_token: access_token
  });

  console.log('🚀 Publishing to @codebytushu Instagram feed...');
  const res = await fetch(`${endpoint}?${params.toString()}`, { method: 'POST' });
  const data = await res.json();

  if (data.error) {
    throw new Error(`Meta API Error (Publish): ${data.error.message}`);
  }

  console.log(`🎉 Success! Post is LIVE on Instagram! Post ID: ${data.id}`);
  return data.id;
}

/**
 * Full publishing workflow
 */
async function publishPost(imageUrl, caption) {
  try {
    const config = loadConfig();
    const containerId = await createMediaContainer(imageUrl, caption, config);
    
    // Wait 5 seconds for Meta to process the image container
    console.log('⏳ Waiting 5 seconds for processing...');
    await new Promise(r => setTimeout(r, 5000));

    const publishedId = await publishMediaContainer(containerId, config);
    return publishedId;
  } catch (err) {
    console.error('❌ Failed to publish post:', err.message);
  }
}

// Check account connection
async function checkAccount() {
  try {
    const config = loadConfig();
    const { instagram_account_id, access_token, graph_api_version = 'v21.0' } = config.instagram;
    const url = `https://graph.facebook.com/${graph_api_version}/${instagram_account_id}?fields=username,name,profile_picture_url,followers_count,media_count&access_token=${access_token}`;

    console.log('🔍 Checking Instagram connection...');
    const res = await fetch(url);
    const data = await res.json();

    if (data.error) {
      console.error('❌ Connection Failed:', data.error.message);
    } else {
      console.log('✅ Connected successfully!');
      console.log(`👤 Username: @${data.username}`);
      console.log(`👥 Followers: ${data.followers_count}`);
      console.log(`📸 Total Posts: ${data.media_count}`);
    }
  } catch (err) {
    console.error('❌ Error checking account:', err.message);
  }
}

// CLI argument handling
const args = process.argv.slice(2);
if (args[0] === 'check') {
  checkAccount();
} else if (args[0] === 'publish') {
  const imageUrl = args[1];
  const caption = args[2] || 'Follow @codebytushu for more daily coding tips! 🚀 #codebytushu #javascript';
  if (!imageUrl) {
    console.log('Usage: node poster.js publish <IMAGE_PUBLIC_URL> "[CAPTION]"');
  } else {
    publishPost(imageUrl, caption);
  }
} else {
  console.log('CodeByTushu Instagram Automation CLI:');
  console.log('  node poster.js check                     - Test connection & check followers');
  console.log('  node poster.js publish <IMAGE_URL> [CAPTION] - Publish image directly to IG');
}

module.exports = { publishPost, checkAccount };
