# InternTrack - Render.com Deployment Guide

## Quick Deployment to Render (5 minutes)

### Step 1: Create GitHub Repository
1. Go to [github.com](https://github.com) and sign in (or create account)
2. Click **"New"** to create a new repository
3. Name it: `interntrack`
4. Click **"Create repository"**
5. Copy the commands shown and run in terminal:

```bash
cd c:\Users\Michael John Ilagan\Downloads\interntrack\interntrack
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/interntrack.git
git push -u origin main
```

Replace `YOUR_USERNAME` with your actual GitHub username.

### Step 2: Deploy to Render
1. Go to [render.com](https://render.com)
2. Sign up with GitHub (or email)
3. Click **"New +"** → **"Web Service"**
4. Select the **`interntrack`** repository
5. Settings:
   - **Name:** interntrack
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `gunicorn app:app`
   - **Environment:** Python 3
6. Click **"Create Web Service"**

### Step 3: Wait for Deployment
- Render will build and deploy automatically
- You'll get a URL like: `https://interntrack-xxxx.onrender.com`
- Click the URL to access your app!

### Step 4: Share the Link
Your InternTrack is now **live on the internet**!
Share the URL with anyone to access it.

---

## ⚠️ Important Notes

**Database Reset:** Data resets every time Render restarts (free tier). 
**For Production:** Upgrade to paid plan or add a PostgreSQL database.

**URL Format:** 
- Your app: `https://interntrack-xxxx.onrender.com`
- Replace `interntrack` with your chosen service name

---

## Need Help?
- [Render Documentation](https://render.com/docs)
- [GitHub Getting Started](https://docs.github.com/en/get-started)
