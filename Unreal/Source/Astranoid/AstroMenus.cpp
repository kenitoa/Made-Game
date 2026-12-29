#include "AstroSession.h"

#include "AstroBase.h"
#include "AstroStory.h"
#include "HAL/IConsoleManager.h"

namespace
{
struct FZoneName
{
    const TCHAR* Id;
    const TCHAR* Label;
};

constexpr FZoneName Districts[] = {
    { TEXT("H"), TEXT("중앙 거주 링") },
    { TEXT("S"), TEXT("태양광 능선") },
    { TEXT("R"), TEXT("정비 격납구") },
    { TEXT("O"), TEXT("분화구 관측구") }
};

struct FGuideLeaf
{
    const TCHAR* Title;
    const TCHAR* Text;
};

constexpr FGuideLeaf Handbook[] = {
    { TEXT("첫 출근 · 언덕 아래서 기다릴게"),
      TEXT("관제실까지 올라오지 마. 내가 마중 나갈게. 흰 지붕이 보이는 데까지만 내려와.  — 서린\n\n")
      TEXT("WASD로 걷고 마우스로 시점을 돌려. 휠로 거리를 맞춰 봐.\n")
      TEXT("T로 목표에 가서 E로 말을 걸면 돼. Shift로 달리고 Space로 뛰어. 공중에서 한 번 더 누르면 활공이야.") },
    { TEXT("릴레이 · 에어록 내리막"),
      TEXT("발신기 3m 안에서 Q를 누르면 첫 문이 보여. Shift를 누른 채 금빛 문 네 개를 차례로 지나가.\n")
      TEXT("다음 문이 안 켜지면 두세 걸음 물러나서 다시 뛰어. 걸어서는 안 되더라.\n")
      TEXT("길을 놓치면 Q를 한 번 더. 시간제한은 없어. 최고 기록은 J에서 확인해.") },
    { TEXT("실내 탐사 · 밤새 빛나던 잎"),
      TEXT("가람이 말한 관측 돔은 통합 기록실 남서쪽에 있어. 돔 번호는 H-BASE35야.\n")
      TEXT("문 앞에서 E로 들어가 수경 재배조를 조사해. 분석을 마치고 실외로 나와야 일지에 기록돼.\n")
      TEXT("밖에서는 Q로 발신기 신호를 읽고 별빛 조각을 회수해. 12개를 모으면 마음껏 활공할 수 있어.") },
    { TEXT("공동 작업장 · 첫 전력"),
      TEXT("에어록 훈련 뒤 가람과 계약하고 K로 기지 의뢰를 확인해. 서쪽 단말에서 데크를 펼쳐.\n")
      TEXT("가운데 통로는 비워 둬. 집광기를 먼저 놓고 공작대를 켜면 측량탑 도면을 복원할 수 있어.\n")
      TEXT("서쪽 보급품 상자에서 자재를 가져와. 측량탑을 설치하고 전원까지 켜야 해.") },
    { TEXT("원정대 · 바람길을 여는 법"),
      TEXT("고도 기록을 제출하고 승무원실로 동료를 초대해. 각자 부탁한 일을 끝내면 같이 다닐 수 있어.\n")
      TEXT("1·2·3으로 교대하고 C로 기술을 써. 능선 송풍기에서 단비의 펄스가 켜져 있을 때 다온의 순풍을 연결해 봐.\n")
      TEXT("재배실에서 휴대식을 챙겨 두면 지상에서 G로 추진력을 40 회복해.") },
    { TEXT("개인 부지 · 호숫가와 정박지"),
      TEXT("작업장 복구가 끝나면 밖에서 B를 눌러 봐. 내가 보낸 편지가 있을 거야.\n")
      TEXT("단비는 침대에서도 행성이 보이는 정박지가 좋대. 난 벚꽃 호숫가로 골랐어. 둘 다 답사해 봐.\n")
      TEXT("집터 값은 정착금과 같은 500크레딧이야. 계약한 뒤에는 부지를 바꿀 수 없어.") },
    { TEXT("내 집 짓기 · 침대 옆 창문"),
      TEXT("B로 집터를 열고 골조에서 바닥을 먼저 골라. 문에서 침대까지 한 줄은 비워 둬.\n")
      TEXT("침대는 가구에 있어. 창을 어디에 낼지 애매하면 둘러보기에서 침대 옆에 서 봐.\n")
      TEXT("부품을 옮기거나 철거할 수 있어. 철거한 자재는 전부 돌아와.") }
};
constexpr int32 LeafCount = UE_ARRAY_COUNT(Handbook);

void OpenLeaf(FAstroSession& S, int32 Index)
{
    TArray<FAstroChoice> Actions;
    if (Index > 0)
        Actions.Add({ TEXT("이전 쪽"), [&S, Index]() { OpenLeaf(S, Index - 1); } });
    if (Index + 1 < LeafCount)
        Actions.Add({ TEXT("다음 쪽"), [&S, Index]() { OpenLeaf(S, Index + 1); } });
    Actions.Add({ TEXT("목차"), [&S]() { S.Guide(); } });
    Actions.Add({ TEXT("덮기"), []() {} });
    S.Panel(Handbook[Index].Title, Handbook[Index].Text, MoveTemp(Actions));
}

void SoundMenu(FAstroSession& S)
{
    TArray<FAstroChoice> Actions;
    FString Summary;
    auto AddChannel = [&S, &Actions, &Summary](const FString& Key, const FString& Label)
    {
        const int32 Volume = 100 - FMath::Clamp(S.Count(Key), 0, 100);
        Summary += FString::Printf(TEXT("%s  %d%%    "), *Label, Volume);
        auto SetLevel = [&S, Key](int32 Level)
        {
            S.Set(Key, 100 - FMath::Clamp(Level, 0, 100));
            S.Save();
            SoundMenu(S);
        };
        if (Volume > 0)
            Actions.Add({ Label + TEXT(" 줄이기"), [SetLevel, Volume]() { SetLevel(Volume - 10); } });
        if (Volume < 100)
            Actions.Add({ Label + TEXT(" 키우기"), [SetLevel, Volume]() { SetLevel(Volume + 10); } });
        Actions.Add({ Label + (Volume ? TEXT(" 끄기") : TEXT(" 100%로 켜기")), [SetLevel, Volume]() { SetLevel(Volume ? 0 : 100); } });
    };
    AddChannel(TEXT("musicCut"), TEXT("배경음"));
    AddChannel(TEXT("effectsCut"), TEXT("효과음"));
    Actions.Add({ TEXT("환경 설정"), [&S]() { S.Settings(); } });
    S.Panel(TEXT("소리 설정"), Summary, MoveTemp(Actions));
}

void VideoChoice(FAstroSession& S, TArray<FAstroChoice>& Actions, const TCHAR* Name,
    const TCHAR* Label, const TCHAR* Unit, int32 First, int32 Second, int32 Third = 0)
{
    IConsoleVariable* Variable = IConsoleManager::Get().FindConsoleVariable(Name);
    if (!Variable) return;
    const int32 Current = FMath::RoundToInt(Variable->GetFloat());
    const int32 Next = Current == First ? Second : Current == Second && Third ? Third : First;
    Actions.Add({ FString::Printf(TEXT("%s · %d%s → %d%s"), Label, Current, Unit, Next, Unit),
        [&S, Variable, Next]()
        {
            // Defaults are set in [SystemSettings], above ECVF_SetByGameSetting.
            Variable->Set(static_cast<float>(Next), ECVF_SetByCode);
            S.Settings();
            if (FMath::RoundToInt(Variable->GetFloat()) != Next)
                S.Notify(TEXT("실행 환경에서 이 설정을 고정했습니다."));
        } });
}
}

void FAstroSession::Map()
{
    if (!Interior.IsEmpty() || Site == TEXT("tour"))
    {
        Notify(TEXT("실외로 나가면 지도를 열 수 있습니다."));
        return;
    }
    TArray<FAstroChoice> Actions;
    FString Here;
    for (const auto& District : Districts)
    {
        const FString Id = District.Id;
        if (Zone == Id) Here = District.Label;
        else if (Has(FString(TEXT("visit-")) + Id))
            Actions.Add({ FString(TEXT("전송 · ")) + District.Label, [this, Id]() { Travel(Id); } });
    }
    FString Summary = FString(TEXT("현재 위치 · ")) + Here + TEXT("\n방문한 다른 구역으로 빠르게 이동할 수 있습니다.");
    if (Has(TEXT("SQ-S1")))
        Summary += Has(TEXT("R04")) ? TEXT("\n거주 링과 격납구 직결 통로 개통") : TEXT("\n격납구 동쪽의 화물 분기기를 복구하면 직결 통로가 열립니다.");
    const FString Id = AstroStory::Target(*this);
    if (!Id.IsEmpty())
        Actions.Add({ AstroStory::IsRacing(*this) ? TEXT("다음 관문 바라보기") : TEXT("현재 목표로 이동"), [this, Id]() { GoTo(Id); } });
    if (Has(TEXT("H02"))) Actions.Add({ TEXT("기지와 원정대"), [this]() { AstroBase::Menu(*this); } });
    Actions.Add({ TEXT("탐사 일지"), [this]() { Journal(); } });
    Actions.Add({ TEXT("지도 닫기"), []() {} });
    Panel(TEXT("기지 지도"), Summary, MoveTemp(Actions));
}

void FAstroSession::Guide()
{
    TArray<FAstroChoice> Actions;
    for (int32 Index = 0; Index < LeafCount; ++Index)
        Actions.Add({ Handbook[Index].Title, [this, Index]() { OpenLeaf(*this, Index); } });
    Actions.Add({ TEXT("덮기"), []() {} });
    Panel(TEXT("서린의 탐사 수첩"),
        TEXT("H 수첩   M 지도   J 일지   B 부지   K 기지   T 길 안내\n")
        TEXT("방향키로 항목 선택   Enter로 확인   Esc로 닫기 또는 일시정지"), MoveTemp(Actions));
}

void FAstroSession::Settings()
{
    TArray<FAstroChoice> Actions;
    Actions.Add({ bToggleSprint ? TEXT("달리기 · 한 번 눌러 전환") : TEXT("달리기 · 누르고 있는 동안"),
        [this]() { bToggleSprint = !bToggleSprint; Save(); Settings(); } });
    Actions.Add({ bReducedMotion ? TEXT("모션 줄이기 · 켜짐") : TEXT("모션 줄이기 · 꺼짐"),
        [this]() { bReducedMotion = !bReducedMotion; Save(); Settings(); } });
    VideoChoice(*this, Actions, TEXT("t.MaxFPS"), TEXT("최대 프레임"), TEXT(" FPS"), 30, 60);
    VideoChoice(*this, Actions, TEXT("r.ScreenPercentage"), TEXT("렌더 해상도"), TEXT("%"), 60, 77, 100);
    Actions.Add({ TEXT("소리 설정"), [this]() { SoundMenu(*this); } });
    Actions.Add({ TEXT("탐사 계속하기"), []() {} });
    Panel(TEXT("환경 설정"), TEXT("그래픽 설정은 이번 접속에 적용됩니다.\n화면이 끊기면 렌더 해상도를 낮춰 보세요."), MoveTemp(Actions));
}

void FAstroSession::StartOver()
{
    FAstroSession Fresh;
    Fresh.Mark(TEXT("visit-H"));
    Fresh.Mark(TEXT("terrain-v2"));
    Fresh.SaveSequence = SaveSequence;
    Fresh.bSaveBlocked = bSaveBlocked;
    Fresh.bToggleSprint = bToggleSprint;
    Fresh.bReducedMotion = bReducedMotion;
    Fresh.Set(TEXT("musicCut"), Count(TEXT("musicCut")));
    Fresh.Set(TEXT("effectsCut"), Count(TEXT("effectsCut")));
    Fresh.RealTime = RealTime;
    if (!Fresh.Save())
    {
        bSaveBlocked = Fresh.bSaveBlocked;
        Pause();
        Notify(Fresh.Toast);
        return;
    }
    // Keep the running session intact until the replacement has reached disk.
    Fresh.Points = MoveTemp(Points);
    Fresh.Navigate = MoveTemp(Navigate);
    Fresh.Quit = MoveTemp(Quit);
    Fresh.Revision = Revision + 1;
    Fresh.MenuRevision = MenuRevision + 1;
    *this = MoveTemp(Fresh);
}

void FAstroSession::Pause()
{
    TArray<FAstroChoice> Actions;
    Actions.Add({ TEXT("탐사 계속하기"), []() {} });
    Actions.Add({ TEXT("서린의 탐사 수첩"), [this]() { Guide(); } });
    if (Interior.IsEmpty() && Site == TEXT("field"))
    {
        Actions.Add({ TEXT("기지 지도"), [this]() { Map(); } });
        Actions.Add({ TEXT("탐사 일지"), [this]() { Journal(); } });
        Actions.Add({ TEXT("개인 부지"), [this]() { AstroBase::Home(*this); } });
    }
    Actions.Add({ TEXT("환경 설정"), [this]() { Settings(); } });
    Actions.Add({ TEXT("처음부터 시작"), [this]()
        {
            Panel(TEXT("처음부터 시작"), TEXT("현재 저장 기록을 새 기록으로 교체할까요?"), {
                { TEXT("취소"), [this]() { Pause(); } },
                { TEXT("새 게임 시작"), [this]() { StartOver(); } }
            });
        } });
    if (Quit)
    {
        Actions.Add({ TEXT("저장 후 종료"), [this]()
            {
                if (Save()) Quit();
                else Pause();
            } });
    }
    Panel(TEXT("일시정지"), bSaveBlocked ? TEXT("현재 진행 상황을 저장할 수 없습니다.") : AstroStory::Objective(*this), MoveTemp(Actions));
}
