from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import CommunityComment, CommunityPost, User
from app.schemas import CommunityCommentCreate, CommunityPostCreate
from app.security import get_current_user

router = APIRouter(prefix="/community", tags=["Farmer Community"])


def _safe_author_name(user: User) -> str:
    parts = user.full_name.strip().split()
    if len(parts) >= 2:
        return f"{parts[0]} {parts[1][0]}."
    return parts[0] if parts else "Farmer"


def _serialize_post(post: CommunityPost) -> dict:
    return {
        "id": post.id,
        "author_display_name": post.author_display_name,
        "region": post.region,
        "crop_type": post.crop_type,
        "title": post.title,
        "content": post.content,
        "is_flagged": post.is_flagged,
        "created_at": post.created_at.isoformat() if post.created_at else None,
        "comments": [
            {
                "id": c.id,
                "author_display_name": c.author_display_name,
                "content": c.content,
                "created_at": c.created_at.isoformat() if c.created_at else None,
            }
            for c in post.comments
            if not c.is_flagged
        ],
    }


@router.get("/posts")
def list_posts(
    crop_type: str = Query(default=""),
    q: str = Query(default=""),
    db: Session = Depends(get_db),
):
    query = db.query(CommunityPost).filter(CommunityPost.is_approved == True)
    if crop_type:
        query = query.filter(CommunityPost.crop_type == crop_type.lower())
    rows = query.order_by(CommunityPost.created_at.desc()).limit(50).all()

    q_low = q.strip().lower()
    out = []
    for p in rows:
        if q_low and q_low not in p.title.lower() and q_low not in p.content.lower():
            continue
        out.append(_serialize_post(p))
    return out


@router.post("/posts", status_code=status.HTTP_201_CREATED)
def create_post(
    payload: CommunityPostCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    region = payload.region.strip()
    if current_user.profile and region == "India":
        region = f"{current_user.profile.district}, {current_user.profile.state}".strip(", ") or "India"

    post = CommunityPost(
        author_id=current_user.id,
        author_display_name=_safe_author_name(current_user),
        region=region,
        crop_type=payload.crop_type.lower().strip(),
        title=payload.title.strip(),
        content=payload.content.strip(),
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    return _serialize_post(post)


@router.post("/posts/{post_id}/comments", status_code=status.HTTP_201_CREATED)
def add_comment(
    post_id: int,
    payload: CommunityCommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = db.query(CommunityPost).filter(CommunityPost.id == post_id, CommunityPost.is_approved == True).first()
    if not post:
        raise HTTPException(status_code=404, detail="Community post not found.")
    comment = CommunityComment(
        post_id=post.id,
        author_id=current_user.id,
        author_display_name=_safe_author_name(current_user),
        content=payload.content.strip(),
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return {
        "id": comment.id,
        "author_display_name": comment.author_display_name,
        "content": comment.content,
        "created_at": comment.created_at.isoformat() if comment.created_at else None,
    }


@router.post("/posts/{post_id}/flag")
def flag_post(
    post_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = db.query(CommunityPost).filter(CommunityPost.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found.")
    post.is_flagged = True
    db.commit()
    return {"status": "flagged_for_moderation"}
