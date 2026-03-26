# InternTrack - Hugging Face Spaces Deployment Guide

## Overview
Deploy InternTrack to **Hugging Face Spaces** - completely free, no credit card needed, always running.

---

## Step 1: Create Hugging Face Account

1. Go to [huggingface.co](https://huggingface.co)
2. Click **"Sign Up"**
3. Create account with email (no credit card required)
4. Verify email

---

## Step 2: Create a Dockerfile for Hugging Face

Create a file named `Dockerfile` in your project root:

```dockerfile
FROM python:3.11-slim

WORKDIR /app

# Copy requirements
COPY requirements.txt .

# Install dependencies
RUN pip install --no-cache-dir -r requirements.txt

# Copy app files
COPY . .

# Expose port (Hugging Face uses port 7860, but we'll bind to 5000)
EXPOSE 5000

# Run the app
CMD ["python", "app.py"]
```

---

## Step 3: Update app.py for Hugging Face

Open `app.py` and modify the host binding at the bottom:

**Find this:**
```python
if __name__ == "__main__":
    if not IS_CLOUD:
        webbrowser.open("http://localhost:5000")
    
    app.run(host="0.0.0.0", port=5000, debug=False)
```

**Replace with:**
```python
if __name__ == "__main__":
    if not IS_CLOUD:
        webbrowser.open("http://localhost:5000")
    
    # For Hugging Face Spaces, use environment variable PORT if available
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
```

---

## Step 4: Commit and Push to GitHub

```bash
cd c:\Users\Michael John Ilagan\Downloads\interntrack\interntrack
git add Dockerfile
git add app.py
git commit -m "Add Dockerfile and update for Hugging Face deployment"
git push origin main
```

---

## Step 5: Deploy to Hugging Face Spaces

### 5a: Create New Space
1. Go to [huggingface.co/spaces](https://huggingface.co/spaces)
2. Click **"Create new Space"**
3. Fill in:
   - **Space name:** `interntrack` (or similar)
   - **License:** Choose any (or skip)
   - **Space SDK:** Select **"Docker"**
   - **Visibility:** Public or Private (your choice)
4. Click **"Create Space"**

### 5b: Configure Space with GitHub

You have two options:

#### **Option A: Connect GitHub (Recommended)**
1. In your Space, click **"Settings"** (top right)
2. Go to **"GitHub"** section
3. Click **"Connect a GitHub repository"**
4. Select: `AlphaOmegaMJ/inter`
5. Save
6. Space will auto-deploy from GitHub!

#### **Option B: Upload Files Manually**
1. Click **"Files"** tab in your Space
2. Drag and drop your project files
3. Hugging Face will detect `Dockerfile` and deploy automatically

### 5c: Wait for Deployment
- Hugging Face will build your Docker image
- Takes ~5-10 minutes first time
- You'll see a green checkmark when ready

---

## Step 6: Access Your App

Your app will be available at:
```
https://huggingface.co/spaces/YOUR_USERNAME/interntrack
```

Click the **"App"** tab or the link to access your InternTrack!

---

## Step 7: (Optional) Get Direct Link

If you want a direct URL (not embedded):
1. Go to your Space
2. Click the **share icon** (top right)
3. Copy the **"Direct link to the app"**

Share that link with anyone to access InternTrack!

---

## Database & Data Persistence

**Important:** Hugging Face Spaces ephemeral storage means data resets on restart.

### For Persistent Storage (Free):
You have two options:

#### **Option 1: Use Hugging Face Datasets (Free)**
```python
# In app.py, add at top:
from huggingface_hub import hf_hub_download, upload_file
import os

# Store database in Hugging Face repo
HF_REPO = "AlphaOmegaMJ/interntrack-data"

def backup_database():
    if os.path.exists("interntrack.db"):
        upload_file(
            path_or_fileobj="interntrack.db",
            path_in_repo="interntrack.db",
            repo_id=HF_REPO,
            repo_type="dataset"
        )

def load_database():
    try:
        hf_hub_download(
            repo_id=HF_REPO,
            filename="interntrack.db",
            repo_type="dataset",
            local_dir="."
        )
    except:
        pass  # First run, db doesn't exist yet
```

#### **Option 2: Use SQLite (Ephemeral - Data Resets)**
- Current setup uses `/tmp/interntrack.db`
- Data resets when Space restarts (no persistence)
- Good for testing only

---

## Troubleshooting

### App won't start?
1. Check **"Logs"** tab in your Space settings
2. Look for error messages
3. Common issues:
   - Missing `requirements.txt` - make sure it's in root
   - Port already in use - Hugging Face manages this automatically
   - Python version mismatch - try `python:3.10-slim` in Dockerfile

### Can't connect to database?
- Default is ephemeral (resets on restart)
- Add Hugging Face Dataset integration for persistence

### Updates not showing?
- If using GitHub connection: wait ~1 minute for auto-redeploy
- Manual upload: file changes are instant

### Space is sleeping?
- Free tier might throttle after inactivity
- Hugging Face keeps free Spaces running, but may reduce resources

---

## ✅ You're Done!

- ✅ InternTrack deployed to Hugging Face Spaces
- ✅ Free forever (no credit card)
- ✅ Accessible worldwide via web link
- ✅ Auto-updates from GitHub

Share your Space link with your team and start tracking interns! 🎉

---

## Next Steps

1. **Add data persistence** if you need data to survive restarts
2. **Customize the domain** (if paid Hugging Face upgrade)
3. **Monitor logs** if issues occur
4. **Share the link** with your AG&P team
