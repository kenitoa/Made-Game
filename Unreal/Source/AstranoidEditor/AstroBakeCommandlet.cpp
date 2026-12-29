#include "AstroBakeCommandlet.h"
#include "AssetCompilingManager.h"
#include "AssetRegistry/AssetRegistryModule.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshSourceData.h"
#include "Engine/Texture2D.h"
#include "HAL/FileManager.h"
#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionCustom.h"
#include "Materials/MaterialExpressionMultiply.h"
#include "Materials/MaterialExpressionScalarParameter.h"
#include "Materials/MaterialExpressionTextureCoordinate.h"
#include "Materials/MaterialExpressionTime.h"
#include "Materials/MaterialExpressionVectorParameter.h"
#include "Materials/MaterialExpressionVertexColor.h"
#include "MeshDescription.h"
#include "Misc/FileHelper.h"
#include "Misc/PackageName.h"
#include "Misc/Paths.h"
#include "UObject/Package.h"
#include "StaticMeshAttributes.h"
#include "UObject/SavePackage.h"

IMPLEMENT_MODULE(FDefaultModuleImpl, AstranoidEditor);

namespace
{
template<class T>
T* Asset(const FString& Name)
{
    const FString Path = TEXT("/Game/Astro/") + Name;
    if (T* Existing = LoadObject<T>(nullptr, *(Path + TEXT(".") + Name), nullptr, LOAD_NoWarn | LOAD_Quiet))
    {
        Existing->PreEditChange(nullptr);
        return Existing;
    }
    UPackage* Package = CreatePackage(*Path);
    Package->FullyLoad();
    T* Result = NewObject<T>(Package, FName(*Name), RF_Public | RF_Standalone);
    FAssetRegistryModule::AssetCreated(Result);
    return Result;
}

bool Write(UObject* Object)
{
    UPackage* Package = Object->GetOutermost();
    Package->MarkPackageDirty();
    const FString Path = FPackageName::LongPackageNameToFilename(Package->GetName(), FPackageName::GetAssetPackageExtension());
    FSavePackageArgs Args;
    Args.TopLevelFlags = RF_Public | RF_Standalone;
    return UPackage::SavePackage(Package, Object, *Path, Args);
}

using Editor = UMaterialEditingLibrary;

template<typename T>
T* Node(UMaterial* Material, int32 X, int32 Y)
{
    return CastChecked<T>(Editor::CreateMaterialExpression(Material, T::StaticClass(), X, Y));
}

UMaterialExpressionScalarParameter* Scalar(UMaterial* Material, FName Name, float Value, int32 Y)
{
    auto* Parameter = Node<UMaterialExpressionScalarParameter>(Material, -430, Y);
    Parameter->ParameterName = Name;
    Parameter->DefaultValue = Value;
    return Parameter;
}

UMaterial* MakeMaterial(const FString& Name)
{
    UMaterial* Material = Asset<UMaterial>(Name);
    Editor::DeleteAllMaterialExpressions(Material);
    const bool Sky = Name == TEXT("M_Sky");
    const bool Uniform = Name == TEXT("M_Surface");
    const bool Imported = Name == TEXT("M_Model");
    const bool Water = Name == TEXT("M_Water");
    const bool Terrain = Name == TEXT("M_Terrain");
    Material->TwoSided = !Uniform;
    Material->SetShadingModel(Sky ? MSM_Unlit : MSM_DefaultLit);
    bool NeedsRecompile = false;
    Material->SetMaterialUsage(NeedsRecompile, MATUSAGE_InstancedStaticMeshes);
    if (Imported) Material->SetMaterialUsage(NeedsRecompile, MATUSAGE_Nanite);
    UMaterialExpression* Color = nullptr;
    if (Uniform || Sky)
    {
        auto* Tint = Node<UMaterialExpressionVectorParameter>(Material, -950, -300);
        Tint->ParameterName = Sky ? TEXT("SkyTint") : TEXT("Tint");
        Tint->DefaultValue = FLinearColor::White;
        Color = Tint;
    }
    if (!Uniform)
    {
        auto* Paint = Node<UMaterialExpressionVertexColor>(Material, -950, 50);
        if (Sky)
        {
            auto* Product = Node<UMaterialExpressionMultiply>(Material, -480, 0);
            Product->A.Connect(0, Color);
            Product->B.Connect(0, Paint);
            Color = Product;
        }
        else Color = Paint;
    }
    if (Terrain || Water)
    {
        auto* Detail = Node<UMaterialExpressionCustom>(Material, -580, -240);
        Detail->OutputType = CMOT_Float3;
        Detail->Inputs.SetNum(3);
        Detail->Inputs[0].InputName = TEXT("Pigment");
        Detail->Inputs[0].Input.Connect(0, Color);
        Detail->Inputs[1].InputName = TEXT("GroundUV");
        Detail->Inputs[1].Input.Connect(0, Node<UMaterialExpressionTextureCoordinate>(Material,-950,280));
        Detail->Inputs[2].InputName = TEXT("Clock");
        Detail->Inputs[2].Input.Connect(0, Node<UMaterialExpressionTime>(Material,-950,480));
        Detail->Code = Water
            ? TEXT("float2 p=GroundUV; float ripples=sin(p.x*4.7+p.y*2.1+Clock*1.3)+sin(p.y*8.1+sin(p.x*3.7-Clock)-Clock*1.7); return Pigment*(0.97+0.10*ripples)+0.11*pow(saturate(ripples*0.5),9);")
            : TEXT("float2 p=GroundUV; float grain=frac(52.982*frac(dot(floor(p*35),float2(.06711,.00584)))); float fade=saturate(1-length(fwidth(p))*18); return Pigment*(1+fade*.24*(grain-.5)+.042*sin(p.x*2+sin(4*p.y))*cos(p.y*3.1));");
        Color = Detail;
    }
    Editor::ConnectMaterialProperty(Color,TEXT(""),Sky ? MP_EmissiveColor : MP_BaseColor);
    if (Imported || Uniform)
    {
        auto* Emission = Node<UMaterialExpressionMultiply>(Material,-230,460);
        Emission->A.Connect(0, Color);
        if (Imported)
        {
            auto* Coordinates = Node<UMaterialExpressionTextureCoordinate>(Material,-820,570);
            auto* Metal = Node<UMaterialExpressionCustom>(Material,-560,600);
            Metal->OutputType = CMOT_Float1;
            Metal->Code = TEXT("return Finish.x;");
            Metal->Inputs.SetNum(1);
            Metal->Inputs[0].InputName = TEXT("Finish");
            Metal->Inputs[0].Input.Connect(0,Coordinates);
            Editor::ConnectMaterialProperty(Metal,TEXT(""),MP_Metallic);
            auto* Roughness = Node<UMaterialExpressionCustom>(Material,-560,750);
            Roughness->OutputType = CMOT_Float1;
            Roughness->Code = TEXT("return Finish.y;");
            Roughness->Inputs.SetNum(1);
            Roughness->Inputs[0].InputName = TEXT("Finish");
            Roughness->Inputs[0].Input.Connect(0,Coordinates);
            Editor::ConnectMaterialProperty(Roughness,TEXT(""),MP_Roughness);
            auto* Glow = Node<UMaterialExpressionMultiply>(Material,-520,380);
            Glow->A.Connect(4,Color);
            Glow->B.Connect(0,Scalar(Material,TEXT("Glow"),2.4f,960));
            Emission->B.Connect(0, Glow);
        }
        else
        {
            Editor::ConnectMaterialProperty(Scalar(Material,TEXT("Metal"),0,100),TEXT(""),MP_Metallic);
            Emission->B.Connect(0, Scalar(Material,TEXT("Glow"),0,620));
        }
        Editor::ConnectMaterialProperty(Emission,TEXT(""),MP_EmissiveColor);
    }
    if (!Sky && !Imported)
        Editor::ConnectMaterialProperty(Scalar(Material,TEXT("Rough"),Water ? .14f : .68f,300),TEXT(""),MP_Roughness);
    Material->PostEditChange();
    return Material;
}

struct FSourceVertex
{
    FVector3f Position, Normal;
    uint8 Red, Green, Blue, Glow, Metal, Rough;
    uint16 Reserved;
};
static_assert(sizeof(FSourceVertex) == 32);

bool BakeMesh(const FString& Path, UMaterial* Material)
{
    TUniquePtr<FArchive> File(IFileManager::Get().CreateFileReader(*Path));
    if (!File) return false;
    int32 NumVertices = 0, NumIndices = 0, Nanite = 0;
    *File << NumVertices << NumIndices << Nanite;
    if (NumVertices <= 0 || NumIndices <= 0 || NumIndices % 3 ||
        File->TotalSize() != 12 + 32LL*NumVertices + 4LL*NumIndices) return false;
    TArray<FSourceVertex> Vertices;
    Vertices.SetNumUninitialized(NumVertices);
    File->Serialize(Vertices.GetData(), Vertices.Num()*sizeof(FSourceVertex));
    UStaticMesh* Mesh = Asset<UStaticMesh>(FPaths::GetBaseFilename(Path));
    Mesh->SetNumSourceModels(1);
    auto& Build = Mesh->GetSourceModel(0).BuildSettings;
    Build.bGenerateLightmapUVs = false;
    Build.bRecomputeNormals = false;
    // UV0 stores material constants. Its derivatives cannot define tangents.
    Build.bRecomputeTangents = false;
    Build.bUseMikkTSpace = false;
    Build.bRemoveDegenerates = true;
    Mesh->GetStaticMaterials().Reset();
    Mesh->GetStaticMaterials().Add(FStaticMaterial(Material, TEXT("Surface"), TEXT("Surface")));
    FMeshDescription Description;
    FStaticMeshAttributes Attributes(Description);
    Attributes.Register();
    auto UVs = Attributes.GetVertexInstanceUVs();
    UVs.SetNumChannels(1);
    const FPolygonGroupID Group = Description.CreatePolygonGroup();
    Attributes.GetPolygonGroupMaterialSlotNames()[Group] = TEXT("Surface");
    auto Normals = Attributes.GetVertexInstanceNormals();
    auto Tangents = Attributes.GetVertexInstanceTangents();
    auto Signs = Attributes.GetVertexInstanceBinormalSigns();
    auto Colors = Attributes.GetVertexInstanceColors();
    auto Positions = Attributes.GetVertexPositions();
    Description.ReserveNewVertices(NumVertices);
    Description.ReserveNewVertexInstances(NumIndices);
    for (const FSourceVertex& Vertex : Vertices)
    {
        const FVertexID Id = Description.CreateVertex();
        Positions[Id] = Vertex.Position;
    }
    TArray<FVertexInstanceID> Corners;
    Corners.Reserve(3);
    for (int32 i=0; i<NumIndices; i+=3)
    {
        int32 Ids[3];
        File->Serialize(Ids, sizeof(Ids));
        if (File->IsError()) return false;
        if (Ids[0]==Ids[1] || Ids[1]==Ids[2] || Ids[2]==Ids[0]) continue;
        Corners.Reset();
        for (int32 Index : Ids)
        {
            if (!Vertices.IsValidIndex(Index)) return false;
            const FSourceVertex& V = Vertices[Index];
            const auto Corner = Description.CreateVertexInstance(FVertexID(Index));
            const FVector3f Normal = V.Normal.GetSafeNormal(UE_SMALL_NUMBER,FVector3f::UpVector);
            FVector3f Tangent, Bitangent;
            Normal.FindBestAxisVectors(Tangent,Bitangent);
            Normals[Corner] = Normal;
            Tangents[Corner] = Tangent;
            Signs[Corner] = 1.f;
            Colors[Corner] = FVector4f(V.Red,V.Green,V.Blue,V.Glow)/255.f;
            UVs.Set(Corner, 0, FVector2f(V.Metal,V.Rough)/255.f);
            Corners.Add(Corner);
        }
        Description.CreateTriangle(Group,Corners);
    }
    Mesh->CreateMeshDescription(0, MoveTemp(Description));
    Mesh->CommitMeshDescription(0);
    auto Settings = Mesh->GetNaniteSettings();
    Settings.bEnabled = Nanite != 0;
    Mesh->SetNaniteSettings(Settings);
    Mesh->Build(true);
    FAssetCompilingManager::Get().FinishAllCompilation();
    return Write(Mesh);
}

bool BakeArt(const FString& Path)
{
    TUniquePtr<FArchive> File(IFileManager::Get().CreateFileReader(*Path));
    if (!File) return false;
    int32 Width=0, Height=0;
    *File << Width << Height;
    if (Width<=0 || Width>4096 || Height<=0 || Height>4096 || File->TotalSize()!=8+4LL*Width*Height) return false;
    UTexture2D* Texture=Asset<UTexture2D>(FPaths::GetBaseFilename(Path));
    Texture->Source.Init(Width,Height,1,1,TSF_BGRA8);
    uint8* Pixels=Texture->Source.LockMip(0);
    File->Serialize(Pixels,4LL*Width*Height);
    Texture->Source.UnlockMip(0);
    if (File->IsError()) return false;
    Texture->SRGB=true;
    Texture->LODGroup=TEXTUREGROUP_UI;
    Texture->MipGenSettings=TMGS_NoMipmaps;
    Texture->CompressionSettings=TC_EditorIcon;
    Texture->PostEditChange();
    FAssetCompilingManager::Get().FinishAllCompilation();
    return Write(Texture);
}
}

UAstroBakeCommandlet::UAstroBakeCommandlet()
{
    IsClient = false;
    IsServer = false;
    IsEditor = true;
    LogToConsole = true;
}

int32 UAstroBakeCommandlet::Main(const FString& Params)
{
    const FString Directory = FPaths::ProjectIntermediateDir()/TEXT("AstroBake");
    TArray<FString> Files;
    IFileManager::Get().FindFiles(Files, *(Directory / TEXT("*.mesh")), true, false);
    if (Files.IsEmpty()) return 1;
    UMaterial* Model = nullptr;
    for (const TCHAR* Name : {TEXT("M_Model"),TEXT("M_Surface"),TEXT("M_Vertex"),TEXT("M_Terrain"),TEXT("M_Water"),TEXT("M_Sky")})
    {
        UMaterial* Material = MakeMaterial(Name);
        if (!Write(Material)) return 2;
        if (Material->GetName() == TEXT("M_Model")) Model = Material;
    }
    for (const FString& File : Files)
    {
        if (!BakeMesh(Directory/File, Model))
        {
            UE_LOG(LogTemp, Error, TEXT("Mesh import failed: %s"), *File);
            return 3;
        }
    }
    Files.Reset();
    IFileManager::Get().FindFiles(Files, *(Directory / TEXT("*.bgra")),true,false);
    if (Files.IsEmpty()) return 4;
    for (const FString& File : Files)
        if (!BakeArt(Directory/File)) return 5;
    return 0;
}
